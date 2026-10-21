<?php

declare(strict_types=1);

namespace App\Application\Supplier;

use App\Application\Document\UploadValidator;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Policy\NumberGenerator;
use App\Application\Policy\ReferenceListResolver;
use App\Application\Procurement\ProcurementRecords;
use App\Domain\Document\DocumentScanner;
use App\Domain\Document\DocumentStorage;
use App\Domain\Identity\AuthStatus;
use App\Models\Supplier;
use App\Models\SupplierAccount;
use App\Models\SupplierDocument;
use App\Models\SupplierDocumentReview;
use App\Models\SupplierStatusEvent;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Phase 2.5 (FR-SUP-002 to FR-SUP-006, FR-SUP-009). A supplier registers and
 * uploads its documents; the BAC Secretariat reviews the registration,
 * validates each document and maintains the account-level eligibility
 * (eligible, suspended, blacklisted). Every status change is an append-only
 * event. Which documents are required comes from the reference list
 * `supplier.required_documents` (legal reference data, open item 12).
 */
final class SupplierService
{
    public const REQUIRED_DOCUMENTS_LIST = 'supplier.required_documents';

    public const ELIGIBILITY = ['eligible', 'suspended', 'blacklisted'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementRecords $records,
        private readonly NumberGenerator $numbers,
        private readonly ReferenceListResolver $referenceLists,
        private readonly UploadValidator $uploadValidator,
        private readonly DocumentScanner $scanner,
        private readonly Clock $clock,
    ) {}

    /* ------------------------------------------------- Supplier side */

    /** @param  array<string, mixed>  $profile */
    public function register(array $profile, string $email, string $password, ?string $requestId): Supplier
    {
        return DB::transaction(function () use ($profile, $email, $password, $requestId): Supplier {
            $supplier = Supplier::query()->create([
                ...$this->profileFields($profile),
                'business_number' => $this->numbers->next('supplier.registration', ['fiscal_year' => $this->clock->now()->format('Y')]),
                'status' => 'pending',
                'eligibility_status' => 'eligible',
                'record_version' => 1,
            ]);

            // The account can sign in to complete its documents; it cannot bid until the registration is approved.
            $account = SupplierAccount::query()->create([
                'supplier_id' => $supplier->id,
                'email' => mb_strtolower($email),
                'password' => Hash::make($password),
                'auth_status' => AuthStatus::Active->value,
            ]);

            $this->event($supplier, 'registration', null, 'pending', null, null, $account);
            $this->records->audit($account, 'supplier.registered', 'supplier', (string) $supplier->id, null, null, ['business_number' => $supplier->business_number, 'legal_name' => $supplier->legal_name], null, $requestId);

            return $supplier;
        });
    }

    /** @param  array<string, mixed>  $profile */
    public function updateProfile(SupplierAccount $account, array $profile, ?string $ifMatch, ?string $requestId): Supplier
    {
        return DB::transaction(function () use ($account, $profile, $ifMatch, $requestId): Supplier {
            $supplier = Supplier::query()->whereKey($account->supplier_id)->lockForUpdate()->firstOrFail();

            if (! in_array($supplier->status, ['pending', 'returned'], true)) {
                throw new BusinessValidationException('SUPPLIER_PROFILE_LOCKED', 'The profile can be changed only before submission or after it was returned.', ['supplier' => ['Ask the BAC Secretariat to return the registration first.']]);
            }

            $old = $supplier->only(array_keys($this->profileFields($profile)));
            $this->records->bump($supplier, $ifMatch);
            $supplier->fill($this->profileFields($profile))->save();
            $this->records->audit($account, 'supplier.profile.updated', 'supplier', (string) $supplier->id, null, $old, $this->profileFields($profile), null, $requestId);

            return $supplier;
        });
    }

    public function uploadDocument(SupplierAccount $account, string $documentType, UploadedFile $file, array $meta, ?string $requestId): SupplierDocument
    {
        $this->uploadValidator->validate($file);
        $supplier = Supplier::query()->findOrFail($account->supplier_id);

        if (in_array($supplier->status, ['rejected'], true) || $supplier->eligibility_status === 'blacklisted') {
            throw new BusinessValidationException('SUPPLIER_NOT_ACCEPTING_DOCUMENTS', 'This supplier record does not accept new documents.', ['supplier' => ['The registration was rejected or the supplier is blacklisted.']]);
        }

        $contents = file_get_contents($file->getRealPath() ?: '') ?: '';
        $id = Ulid::generate()->toString();
        $objectKey = 'suppliers/'.$supplier->id.'/'.$id.'/'.$this->uploadValidator->sanitizeFilename($file->getClientOriginalName());

        return DB::transaction(function () use ($account, $supplier, $documentType, $file, $meta, $requestId, $contents, $id, $objectKey): SupplierDocument {
            /** @var DocumentStorage $storage */
            $storage = app('document.storage');
            $storage->put($objectKey, $contents);
            $scan = $this->scanner->scan($storage->absolutePath($objectKey));

            $previous = SupplierDocument::query()
                ->where('supplier_id', $supplier->id)
                ->where('document_type', $documentType)
                ->whereNotIn('id', SupplierDocument::query()->whereNotNull('supersedes_id')->select('supersedes_id'))
                ->latest('created_at')
                ->first();

            $document = SupplierDocument::query()->create([
                'id' => $id,
                'supplier_id' => $supplier->id,
                'document_type' => $documentType,
                'reference_no' => (string) ($meta['reference_no'] ?? ''),
                'issued_on' => $meta['issued_on'] ?? null,
                'valid_until' => $meta['valid_until'] ?? null,
                'supersedes_id' => $previous?->id,
                'original_filename' => $file->getClientOriginalName(),
                'object_key' => $objectKey,
                'sha256' => hash('sha256', $contents),
                'size_bytes' => strlen($contents),
                'scan_result' => $scan->outcome->value,
                'validation' => $scan->isClean() ? 'pending' : 'quarantined',
                'uploaded_by_account' => $account->id,
            ]);

            $this->records->audit($account, 'supplier.document.uploaded', 'supplier_document', $document->id, null, null, [
                'supplier_id' => $supplier->id, 'document_type' => $documentType, 'sha256' => $document->sha256, 'scan_result' => $document->scan_result, 'supersedes_id' => $previous?->id,
            ], null, $requestId);

            return $document;
        });
    }

    public function submitForReview(SupplierAccount $account, ?string $requestId): Supplier
    {
        if (config('suppliers.require_verified_email') && $account->email_verified_at === null) {
            throw new BusinessValidationException('EMAIL_NOT_VERIFIED', 'Verify your email address before submitting the registration.', ['email' => ['Use the code sent to your email.']]);
        }

        return DB::transaction(function () use ($account, $requestId): Supplier {
            $supplier = Supplier::query()->whereKey($account->supplier_id)->lockForUpdate()->firstOrFail();

            if (! in_array($supplier->status, ['pending', 'returned'], true)) {
                throw new BusinessValidationException('SUPPLIER_NOT_SUBMITTABLE', 'The registration was already submitted.', ['supplier' => ['Wait for the BAC Secretariat to review it.']]);
            }

            $from = $supplier->status;
            $supplier->status = 'under_review';
            $supplier->submitted_at = $this->clock->now();
            $supplier->record_version = (int) $supplier->record_version + 1;
            $supplier->save();
            $this->event($supplier, 'registration', $from, 'under_review', null, null, $account);
            $this->records->audit($account, 'supplier.registration.submitted', 'supplier', (string) $supplier->id, null, ['status' => $from], ['status' => 'under_review'], null, $requestId);

            return $supplier;
        });
    }

    /* -------------------------------------------- BAC Secretariat side */

    /** approve | return | reject the registration (FR-SUP-004). */
    public function decideRegistration(Supplier $supplier, string $decision, ?string $reason, User $actor, ?string $ifMatch, ?string $requestId): Supplier
    {
        $permission = ['approve' => 'supplier.registration.approve', 'return' => 'supplier.registration.return', 'reject' => 'supplier.registration.reject'][$decision]
            ?? throw new BusinessValidationException('SUPPLIER_DECISION_UNKNOWN', 'Unknown decision.', ['decision' => ['Use approve, return or reject.']]);
        $this->authorization->authorize($actor, $permission, null, 'supplier');

        if ($decision !== 'approve' && trim((string) $reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A reason is required for this action.', ['reason' => ['Give the reason.']]);
        }

        return DB::transaction(function () use ($supplier, $decision, $reason, $actor, $ifMatch, $requestId): Supplier {
            $locked = Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== 'under_review') {
                throw new BusinessValidationException('INVALID_TRANSITION', 'Only a registration under review can be decided.', ['supplier' => ['The registration is '.$locked->status.'.']]);
            }

            if ($decision === 'approve') {
                $missing = $this->documentProblems($locked);

                if ($missing !== []) {
                    throw new BusinessValidationException('SUPPLIER_DOCUMENTS_INCOMPLETE', 'The registration cannot be approved yet.', ['documents' => $missing]);
                }
            }

            $to = ['approve' => 'approved', 'return' => 'returned', 'reject' => 'rejected'][$decision];
            $this->records->bump($locked, $ifMatch);
            $locked->status = $to;
            $locked->review_note = $reason;
            $locked->reviewed_by = $actor->id;
            $locked->reviewed_at = $this->clock->now();
            $locked->save();
            $this->event($locked, 'registration', 'under_review', $to, $reason, null, $actor);
            $this->records->audit($actor, 'supplier.registration.'.$to, 'supplier', (string) $locked->id, null, ['status' => 'under_review'], ['status' => $to], $reason, $requestId);
            SupplierPortalService::notify((int) $locked->id, 'registration_'.$to, 'Registration '.$to, match ($to) {
                'approved' => 'Your registration was approved. You can now join open opportunities.',
                'returned' => 'Your registration was returned for correction: '.$reason,
                default => 'Your registration was rejected: '.$reason,
            }, 'supplier', (string) $locked->id);

            return $locked;
        });
    }

    /** valid | needs_correction, with the reason recorded (FR-SUP-004). */
    public function validateDocument(SupplierDocument $document, string $decision, ?string $reason, User $actor, ?string $requestId): SupplierDocument
    {
        $this->authorization->authorize($actor, 'supplier.document.validate', null, 'supplier');

        if (! in_array($decision, ['valid', 'needs_correction'], true)) {
            throw new BusinessValidationException('SUPPLIER_DOCUMENT_DECISION_UNKNOWN', 'Unknown decision.', ['decision' => ['Use valid or needs_correction.']]);
        }

        if ($decision === 'needs_correction' && trim((string) $reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A reason is required for this action.', ['reason' => ['Say what must be corrected.']]);
        }

        if ($document->scan_result !== 'clean') {
            throw new BusinessValidationException('DOCUMENT_NOT_CLEAN', 'A file that did not pass the malware scan cannot be validated.', ['document' => ['Ask the supplier for a new file.']]);
        }

        return DB::transaction(function () use ($document, $decision, $reason, $actor, $requestId): SupplierDocument {
            $locked = SupplierDocument::query()->whereKey($document->id)->lockForUpdate()->firstOrFail();
            $old = $locked->validation;
            SupplierDocumentReview::query()->create([
                'supplier_document_id' => $locked->id, 'decision' => $decision, 'reason' => $reason, 'reviewed_by' => $actor->id, 'reviewed_at' => $this->clock->now(),
            ]);
            $locked->validation = $decision;
            $locked->save();
            $this->records->audit($actor, 'supplier.document.'.$decision, 'supplier_document', $locked->id, null, ['validation' => $old], ['validation' => $decision], $reason, $requestId);

            if ($decision === 'needs_correction') {
                SupplierPortalService::notify((int) $locked->supplier_id, 'document_correction', 'A document needs correction', $locked->document_type.': '.$reason, 'supplier_document', $locked->id);
            }

            return $locked;
        });
    }

    /**
     * A staff member opens a supplier's uploaded file to validate it. Only clean
     * files are served, and every access is recorded.
     *
     * @return array{contents: string, name: string}
     */
    public function documentFile(SupplierDocument $document, User $actor, ?string $requestId): array
    {
        $this->authorization->authorize($actor, 'supplier.document.view', null, 'supplier');

        if ($document->scan_result !== 'clean') {
            throw new BusinessValidationException('DOCUMENT_NOT_CLEAN', 'This file did not pass the malware scan and cannot be opened.', ['document' => ['Ask the supplier for a new file.']]);
        }

        /** @var DocumentStorage $storage */
        $storage = app('document.storage');
        $this->records->audit($actor, 'supplier.document.downloaded', 'supplier_document', $document->id, null, null, ['supplier_id' => $document->supplier_id], null, $requestId);

        return ['contents' => $storage->get($document->object_key), 'name' => $document->original_filename];
    }

    /** Account-level eligibility, independent of any one bid (FR-SUP-006). */
    public function setEligibility(Supplier $supplier, string $status, string $reason, ?string $reference, ?string $effectiveUntil, User $actor, ?string $requestId): Supplier
    {
        $this->authorization->authorize($actor, 'supplier.eligibility.manage', null, 'supplier');

        if (! in_array($status, self::ELIGIBILITY, true)) {
            throw new BusinessValidationException('SUPPLIER_ELIGIBILITY_UNKNOWN', 'Unknown eligibility status.', ['status' => ['Use eligible, suspended or blacklisted.']]);
        }

        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A reason is required for this action.', ['reason' => ['Give the reason and its basis.']]);
        }

        return DB::transaction(function () use ($supplier, $status, $reason, $reference, $effectiveUntil, $actor, $requestId): Supplier {
            $locked = Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail();
            $from = $locked->eligibility_status;
            $locked->eligibility_status = $status;
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();
            $this->event($locked, 'eligibility', $from, $status, $reason, $reference, $actor, $effectiveUntil);
            $this->records->audit($actor, 'supplier.eligibility.changed', 'supplier', (string) $locked->id, null, ['eligibility_status' => $from], ['eligibility_status' => $status, 'reference' => $reference, 'effective_until' => $effectiveUntil], $reason, $requestId);

            return $locked;
        });
    }

    /* ---------------------------------------------------------- Reads */

    /**
     * What stops this supplier from bidding today: registration, eligibility,
     * and every required document present, validated and not expired.
     *
     * @return list<string>
     */
    public function biddingProblems(Supplier $supplier): array
    {
        $problems = [];

        if ($supplier->status !== 'approved') {
            $problems[] = 'The supplier registration is not approved.';
        }

        if ($supplier->eligibility_status !== 'eligible') {
            $problems[] = 'The supplier is '.$supplier->eligibility_status.'.';
        }

        return [...$problems, ...$this->documentProblems($supplier, true)];
    }

    /** @return list<string> */
    public function documentProblems(Supplier $supplier, bool $requireValidated = false): array
    {
        $required = $this->referenceLists->effectiveItems(self::REQUIRED_DOCUMENTS_LIST, $this->clock->now());

        if ($required === []) {
            return ['The list of required supplier documents is not configured yet (legal reference data, decision register open item 12).'];
        }

        $today = $this->clock->now()->format('Y-m-d');
        $problems = [];

        foreach ($required as $item) {
            $current = $this->currentDocument($supplier, $item->code);

            if ($current === null) {
                $problems[] = $item->label.' is missing.';
            } elseif ($current->valid_until !== null && $current->valid_until->format('Y-m-d') < $today) {
                $problems[] = $item->label.' expired on '.$current->valid_until->format('Y-m-d').'.';
            } elseif ($current->validation !== 'valid' && ($requireValidated || $current->validation === 'needs_correction' || $current->validation === 'quarantined')) {
                $problems[] = $item->label.' is '.str_replace('_', ' ', $current->validation).'.';
            }
        }

        return $problems;
    }

    public function currentDocument(Supplier $supplier, string $documentType): ?SupplierDocument
    {
        return SupplierDocument::query()
            ->where('supplier_id', $supplier->id)
            ->where('document_type', $documentType)
            ->whereNotIn('id', SupplierDocument::query()->whereNotNull('supersedes_id')->select('supersedes_id'))
            ->latest('created_at')
            ->first();
    }

    /**
     * @param  array<string, mixed>  $profile
     * @return array<string, mixed>
     */
    private function profileFields(array $profile): array
    {
        return array_intersect_key($profile, array_flip(['legal_name', 'trade_name', 'tin', 'organization_type', 'address', 'contact_name', 'contact_email', 'contact_phone', 'philgeps_reference', 'city', 'province', 'contact_position', 'category', 'line_of_business', 'sec_dti_no', 'year_established', 'website']));
    }

    private function event(Supplier $supplier, string $kind, ?string $from, string $to, ?string $reason, ?string $reference, User|SupplierAccount $actor, ?string $effectiveUntil = null): void
    {
        SupplierStatusEvent::query()->create([
            'supplier_id' => $supplier->id,
            'kind' => $kind,
            'from_status' => $from,
            'to_status' => $to,
            'reason' => $reason,
            'reference' => $reference,
            'effective_until' => $effectiveUntil,
            'actor_type' => $actor instanceof User ? 'internal_user' : 'supplier',
            'actor_id' => $actor->id,
            'occurred_at' => $this->clock->now(),
        ]);
    }
}

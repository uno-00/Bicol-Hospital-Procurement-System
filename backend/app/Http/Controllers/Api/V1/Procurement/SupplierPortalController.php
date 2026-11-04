<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Procurement;

use App\Application\Bidding\BidSubmissionService;
use App\Application\Policy\ReferenceListResolver;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Supplier\SupplierAccountService;
use App\Application\Supplier\SupplierPortalService;
use App\Application\Supplier\SupplierService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\BidSubmission;
use App\Models\ProcurementActivity;
use App\Models\Supplier;
use App\Models\SupplierAccount;
use App\Support\Api\ApiResponse;
use App\Support\Api\Exceptions\NotFoundApiException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Supplier-facing endpoints on the separate supplier guard: registration,
 * own profile and documents, open opportunities, sealed bid submission and
 * own receipts. A supplier sees only its own records; staff records never
 * resolve here. The rest of the portal is Phase 4.
 */
final class SupplierPortalController extends Controller
{
    /** Descriptive company details; all optional (questions A9 decides what becomes mandatory). */
    private const OPTIONAL_PROFILE = [
        'city' => ['nullable', 'string', 'max:128'],
        'province' => ['nullable', 'string', 'max:128'],
        'contact_position' => ['nullable', 'string', 'max:128'],
        'category' => ['nullable', 'string', 'max:128'],
        'line_of_business' => ['nullable', 'string', 'max:500'],
        'sec_dti_no' => ['nullable', 'string', 'max:64'],
        'year_established' => ['nullable', 'integer', 'min:1800', 'max:2100'],
        'website' => ['nullable', 'string', 'max:255'],
    ];

    public function register(Request $request, SupplierService $suppliers, SupplierAccountService $accounts): JsonResponse
    {
        $validated = $request->validate([
            'legal_name' => ['required', 'string', 'max:255'],
            'trade_name' => ['nullable', 'string', 'max:255'],
            'tin' => ['required', 'string', 'max:32'],
            'organization_type' => ['required', 'string', 'max:64'],
            'address' => ['required', 'string', 'max:500'],
            'contact_name' => ['required', 'string', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:64'],
            'philgeps_reference' => ['nullable', 'string', 'max:64'],
            ...self::OPTIONAL_PROFILE,
            'email' => ['required', 'email', 'max:255', 'unique:supplier_accounts,email'],
            'password' => ['required', 'string', 'min:12', 'max:255'],
        ]);

        $supplier = $suppliers->register([...$validated, 'contact_email' => $validated['email']], $validated['email'], $validated['password'], $this->requestId($request));
        $accounts->sendVerification(SupplierAccount::query()->where('supplier_id', $supplier->id)->firstOrFail(), $this->requestId($request));

        return ApiResponse::data(['id' => $supplier->id, 'business_number' => $supplier->business_number, 'status' => $supplier->status, 'email_verification' => 'sent'], status: 201);
    }

    /* ------------------------------------------------ Phase 4 portal */

    public function publicOpportunities(Request $request, SupplierPortalService $portal): JsonResponse
    {
        return ApiResponse::data(['opportunities' => $portal->publicOpportunities($request->boolean('open_only', true))]);
    }

    public function publicOpportunity(string $activity, SupplierPortalService $portal): JsonResponse
    {
        return ApiResponse::data($portal->publicOpportunity($activity));
    }

    public function join(string $activity, Request $request, SupplierPortalService $portal): JsonResponse
    {
        $row = $portal->join(ProcurementActivity::query()->findOrFail($activity), $this->account($request), $this->requestId($request));

        return ApiResponse::data(['activity_id' => $row->procurement_activity_id, 'joined_at' => $row->joined_at?->toIso8601String()], status: 201);
    }

    public function participations(Request $request, SupplierPortalService $portal): JsonResponse
    {
        return ApiResponse::data(['participations' => $portal->participations($this->account($request))]);
    }

    public function ask(string $activity, Request $request, SupplierPortalService $portal): JsonResponse
    {
        $validated = $request->validate(['question' => ['required', 'string', 'min:10', 'max:5000']]);
        $row = $portal->askClarification(ProcurementActivity::query()->findOrFail($activity), $this->account($request), $validated['question'], $this->requestId($request));

        return ApiResponse::data(['id' => $row->id], status: 201);
    }

    public function notices(Request $request, SupplierPortalService $portal): JsonResponse
    {
        return ApiResponse::data(['notices' => $portal->notices($this->account($request))]);
    }

    public function readNotice(string $notice, Request $request, SupplierPortalService $portal): JsonResponse
    {
        $portal->markRead($notice, $this->account($request));

        return ApiResponse::data(['read' => true]);
    }

    public function verifyEmail(Request $request, SupplierAccountService $accounts): JsonResponse
    {
        $validated = $request->validate(['token' => ['required', 'string', 'max:128']]);
        $account = $accounts->verify($validated['token'], $this->requestId($request));

        return ApiResponse::data(['email' => $account->email, 'verified' => true]);
    }

    public function resendVerification(Request $request, SupplierAccountService $accounts): JsonResponse
    {
        $accounts->sendVerification($this->account($request), $this->requestId($request));

        return ApiResponse::data(['email_verification' => 'sent']);
    }

    public function forgotPassword(Request $request, SupplierAccountService $accounts): JsonResponse
    {
        $validated = $request->validate(['email' => ['required', 'email', 'max:255']]);
        $accounts->requestReset($validated['email'], $this->requestId($request));

        // The same answer whether or not the email is registered.
        return ApiResponse::data(['message' => 'If the email is registered, a reset code has been sent.'], status: 202);
    }

    public function resetPassword(Request $request, SupplierAccountService $accounts): JsonResponse
    {
        $validated = $request->validate(['token' => ['required', 'string', 'max:128'], 'password' => ['required', 'string', 'min:12', 'max:255']]);
        $accounts->reset($validated['token'], $validated['password'], $this->requestId($request));

        return ApiResponse::data(['password_reset' => true]);
    }

    public function profile(Request $request, SupplierService $suppliers, ReferenceListResolver $referenceLists): JsonResponse
    {
        $supplier = Supplier::query()->with('documents')->findOrFail($this->account($request)->supplier_id);
        $required = $referenceLists->effectiveItems(SupplierService::REQUIRED_DOCUMENTS_LIST, now());

        return ApiResponse::data([
            ...$supplier->only(['id', 'business_number', 'legal_name', 'trade_name', 'tin', 'organization_type', 'address', 'contact_name', 'contact_email', 'contact_phone', 'philgeps_reference', 'status', 'eligibility_status', 'review_note', 'record_version', ...array_keys(self::OPTIONAL_PROFILE)]),
            'submitted_at' => $supplier->submitted_at?->toIso8601String(),
            'created_at' => $supplier->created_at?->toIso8601String(),
            'updated_at' => $supplier->updated_at?->toIso8601String(),
            // The configured document list (legal reference data) and why the supplier cannot bid yet.
            'required_documents' => array_map(static fn ($item): array => ['code' => $item->code, 'label' => $item->label], $required),
            'bidding_problems' => $suppliers->biddingProblems($supplier),
            'email_verified' => $this->account($request)->email_verified_at !== null,
            'documents' => $supplier->documents->map(static fn ($d): array => $d->only(['id', 'document_type', 'reference_no', 'issued_on', 'valid_until', 'validation', 'scan_result', 'supersedes_id', 'original_filename', 'created_at']))->all(),
            // IRR Sec. 82: the declaration on file.
            'beneficial_owners' => \App\Models\BeneficialOwnershipDeclaration::latestFor((int) $supplier->id)?->owners ?? [],
            'beneficial_ownership_declared_at' => \App\Models\BeneficialOwnershipDeclaration::latestFor((int) $supplier->id)?->declared_at?->toIso8601String(),
        ]);
    }

    /** IRR Sec. 82: the supplier declares every natural person who owns or controls it; a new declaration replaces the one on file. */
    public function declareBeneficialOwners(Request $request, \App\Application\Procurement\ProcurementRecords $records): JsonResponse
    {
        $validated = $request->validate([
            'owners' => ['required', 'array', 'min:1', 'max:50'],
            'owners.*.name' => ['required', 'string', 'max:255'],
            'owners.*.nationality' => ['required', 'string', 'max:64'],
            'owners.*.ownership_percent' => ['required', 'numeric', 'min:0', 'max:100'],
            'owners.*.control' => ['required', 'string', 'max:64'],
            'owners.*.position' => ['nullable', 'string', 'max:255'],
            'owners.*.tin_masked' => ['nullable', 'string', 'max:32'],
            'owners.*.relationship_to_brhmc' => ['nullable', 'string', 'max:500'],
        ]);
        $total = array_sum(array_map(static fn (array $owner): float => (float) $owner['ownership_percent'], $validated['owners']));

        if ($total > 100.0) {
            throw new \App\Support\Api\Exceptions\BusinessValidationException('OWNERSHIP_OVER_100', 'The ownership shares add up to more than 100%.', ['owners' => ['Check the percentages.']]);
        }

        $account = $this->account($request);
        $owners = array_map(static fn (array $owner): array => [
            'name' => trim($owner['name']), 'nationality' => trim($owner['nationality']), 'ownership_percent' => (string) $owner['ownership_percent'], 'control' => $owner['control'],
            'position' => $owner['position'] ?? null, 'tin_masked' => $owner['tin_masked'] ?? null, 'relationship_to_brhmc' => $owner['relationship_to_brhmc'] ?? null,
        ], $validated['owners']);

        $row = \Illuminate\Support\Facades\DB::transaction(function () use ($account, $owners, $records, $request): \App\Models\BeneficialOwnershipDeclaration {
            $row = \App\Models\BeneficialOwnershipDeclaration::query()->create(['supplier_id' => $account->supplier_id, 'owners' => $owners, 'declared_by' => $account->id, 'declared_at' => now()]);
            // The names stay in the declaration; the audit record notes the filing only.
            $records->audit($account, 'supplier.beneficial_ownership.declared', 'supplier', (string) $account->supplier_id, null, null, ['declaration_id' => $row->id, 'owners' => count($owners)], null, $request->attributes->get(AssignRequestId::ATTRIBUTE));

            return $row;
        });

        return ApiResponse::data(['id' => (string) $row->id, 'declared_at' => $row->declared_at?->toIso8601String()], status: 201);
    }

    public function updateProfile(Request $request, SupplierService $suppliers): JsonResponse
    {
        $validated = $request->validate([
            'legal_name' => ['sometimes', 'string', 'max:255'], 'trade_name' => ['sometimes', 'nullable', 'string', 'max:255'], 'tin' => ['sometimes', 'string', 'max:32'],
            'organization_type' => ['sometimes', 'string', 'max:64'], 'address' => ['sometimes', 'string', 'max:500'], 'contact_name' => ['sometimes', 'string', 'max:255'],
            'contact_phone' => ['sometimes', 'nullable', 'string', 'max:64'], 'philgeps_reference' => ['sometimes', 'nullable', 'string', 'max:64'],
            ...array_map(static fn (array $rules): array => ['sometimes', ...$rules], self::OPTIONAL_PROFILE),
        ]);

        $supplier = $suppliers->updateProfile($this->account($request), $validated, $request->header('If-Match'), $this->requestId($request));

        return ApiResponse::data(['id' => $supplier->id, 'record_version' => $supplier->record_version]);
    }

    public function document(Request $request, SupplierService $suppliers): JsonResponse
    {
        $validated = $request->validate([
            'document_type' => ['required', 'string', 'max:64'],
            'file' => ['required', 'file', 'max:10240'],
            'reference_no' => ['nullable', 'string', 'max:128'],
            'issued_on' => ['nullable', 'date_format:Y-m-d'],
            'valid_until' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $document = $suppliers->uploadDocument($this->account($request), $validated['document_type'], $validated['file'], $validated, $this->requestId($request));

        return ApiResponse::data(['id' => $document->id, 'validation' => $document->validation, 'scan_result' => $document->scan_result], status: 201);
    }

    public function submit(Request $request, SupplierService $suppliers): JsonResponse
    {
        $supplier = $suppliers->submitForReview($this->account($request), $this->requestId($request));

        return ApiResponse::data(['id' => $supplier->id, 'status' => $supplier->status]);
    }

    /** Opportunities receiving bids: public-facing fields only. */
    public function opportunities(ProcurementActivityService $activities): JsonResponse
    {
        $rows = ProcurementActivity::query()
            ->whereHas('workflowInstance', static fn ($query) => $query->whereIn('current_state', ['posted', 'receiving']))
            ->orderBy('business_number')->get()
            ->map(static fn (ProcurementActivity $a): array => [
                'id' => $a->id, 'reference' => $a->business_number, 'title' => $a->title, 'abc' => (string) $a->abc, 'mode' => $a->mode_label,
                'status' => $a->workflowInstance()->value('current_state'),
                'bid_deadline' => $activities->eventAt($a, 'deadline')?->toIso8601String(),
                'opening_at' => $activities->eventAt($a, 'opening')?->toIso8601String(),
            ])->all();

        return ApiResponse::data(['opportunities' => $rows]);
    }

    public function submitBid(string $activity, Request $request, BidSubmissionService $submissions): JsonResponse
    {
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'bid_security_form' => ['nullable', 'string', 'max:64'],
            'bid_security_amount' => ['nullable', 'numeric', 'min:0'],
            'files' => ['sometimes', 'array', 'max:20'],
            'files.*' => ['file', 'max:'.(int) (config('bidding.max_file_bytes') / 1024)],
        ]);

        $submission = $submissions->submit(ProcurementActivity::query()->findOrFail($activity), $this->account($request), $validated, $request->file('files', []), $this->requestId($request));

        return ApiResponse::data(self::receipt($submission), status: 201);
    }

    public function withdraw(string $submission, Request $request, BidSubmissionService $submissions): JsonResponse
    {
        $record = $submissions->withdraw($this->own($request, $submission), $this->account($request), $this->requestId($request));

        return ApiResponse::data(self::receipt($record));
    }

    public function receipts(Request $request): JsonResponse
    {
        $rows = BidSubmission::query()->where('supplier_id', $this->account($request)->supplier_id)->orderByDesc('submitted_at')->get()->map(static fn (BidSubmission $s): array => self::receipt($s))->all();

        return ApiResponse::data(['receipts' => $rows]);
    }

    /** @return array<string, mixed> */
    private static function receipt(BidSubmission $submission): array
    {
        return [
            'id' => $submission->id, 'activity_id' => $submission->procurement_activity_id, 'receipt_number' => $submission->receipt_number,
            'submitted_at' => $submission->submitted_at->toIso8601String(), 'package_hash' => $submission->package_hash,
            'documents_count' => $submission->documents_count, 'status' => $submission->status, 'withdrawn_at' => $submission->withdrawn_at?->toIso8601String(),
        ];
    }

    private function own(Request $request, string $submissionId): BidSubmission
    {
        $submission = BidSubmission::query()->whereKey($submissionId)->where('supplier_id', $this->account($request)->supplier_id)->first();

        if ($submission === null) {
            throw new NotFoundApiException('NOT_FOUND', 'Bid not found.');
        }

        return $submission;
    }

    private function account(Request $request): SupplierAccount
    {
        /** @var SupplierAccount $account */
        $account = $request->user();

        return $account;
    }

    private function requestId(Request $request): ?string
    {
        return $request->attributes->get(AssignRequestId::ATTRIBUTE);
    }
}

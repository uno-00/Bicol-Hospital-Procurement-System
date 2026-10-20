<?php

declare(strict_types=1);

namespace App\Application\Bidding;

use App\Application\Document\UploadValidator;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Identity\StepUp\StepUpGuard;
use App\Application\Policy\NumberGenerator;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Procurement\ProcurementRecords;
use App\Application\Supplier\SupplierService;
use App\Domain\Bidding\SealedBidVault;
use App\Domain\Bidding\SealedPackage;
use App\Models\BidSubmission;
use App\Models\BidSubmissionFile;
use App\Models\BidSubmissionRejection;
use App\Models\ProcurementActivity;
use App\Models\Supplier;
use App\Models\SupplierAccount;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Exceptions\ForbiddenApiException;
use App\Support\Clock;
use App\Support\Ulid;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * FR-SUP-008, FR-BID-002, FR-BID-003. A supplier submits a sealed bid
 * before the deadline: the amount and the files are encrypted by the vault,
 * the plain amount column stays NULL and the files go to a separate disk.
 * Late submissions are refused and the attempt is kept. Staff see only that a
 * bid was received and when, until the authorised opening.
 */
final class BidSubmissionService
{
    public function __construct(
        private readonly SealedBidVault $vault,
        private readonly AuthorizationPipeline $authorization,
        private readonly StepUpGuard $stepUp,
        private readonly ProcurementActivityService $activities,
        private readonly SupplierService $suppliers,
        private readonly ProcurementRecords $records,
        private readonly NumberGenerator $numbers,
        private readonly UploadValidator $uploadValidator,
        private readonly Clock $clock,
    ) {}

    /**
     * @param  array{amount: string, bid_security_form?: string|null, bid_security_amount?: string|null}  $bid
     * @param  list<UploadedFile>  $files
     */
    public function submit(ProcurementActivity $activity, SupplierAccount $account, array $bid, array $files, ?string $requestId): BidSubmission
    {
        if (! $this->vault->isConfigured()) {
            throw \App\Infrastructure\Bidding\UndecidedCustodyVault::refusal();
        }

        $supplier = Supplier::query()->findOrFail($account->supplier_id);
        $now = CarbonImmutable::instance($this->clock->now());

        if ($activity->workflowInstance()->value('current_state') !== 'receiving') {
            throw new BusinessValidationException('BID_INTAKE_CLOSED', 'This opportunity is not receiving bids.', ['activity' => ['Bid intake is not open.']]);
        }

        $deadline = $this->activities->eventAt($activity, 'deadline');

        if ($deadline === null || $now->greaterThanOrEqualTo($deadline)) {
            BidSubmissionRejection::query()->create(['procurement_activity_id' => $activity->id, 'supplier_id' => $supplier->id, 'attempted_at' => $now, 'reason' => 'late']);
            $this->records->audit($account, 'bidding.submission.rejected_late', 'procurement_activity', $activity->id, null, null, ['supplier_id' => $supplier->id, 'attempted_at' => $now->toIso8601String(), 'deadline' => $deadline?->toIso8601String()], null, $requestId);

            throw new BusinessValidationException('BID_LATE', 'The submission deadline has passed. The attempt was recorded.', ['bid' => ['Late bids are not accepted.']]);
        }

        $problems = $this->suppliers->biddingProblems($supplier);

        if ($problems !== []) {
            throw new BusinessValidationException('SUPPLIER_NOT_ELIGIBLE_TO_BID', 'This supplier cannot bid yet.', ['supplier' => $problems]);
        }

        if (! \App\Models\SupplierParticipation::query()->where('supplier_id', $supplier->id)->where('procurement_activity_id', $activity->id)->exists()) {
            throw new BusinessValidationException('NOT_PARTICIPATING', 'Join the opportunity before submitting a bid.', ['activity' => ['Join first.']]);
        }

        if (! is_numeric($bid['amount']) || bccomp((string) $bid['amount'], '0', 2) <= 0) {
            throw new BusinessValidationException('BID_AMOUNT_INVALID', 'Give the bid amount.', ['amount' => ['A positive amount is required.']]);
        }

        foreach ($files as $file) {
            $this->uploadValidator->validate($file);
        }

        return DB::transaction(function () use ($activity, $account, $supplier, $bid, $files, $now, $requestId): BidSubmission {
            ProcurementActivity::query()->whereKey($activity->id)->lockForUpdate()->firstOrFail();

            $active = BidSubmission::query()->where('procurement_activity_id', $activity->id)->where('supplier_id', $supplier->id)->where('status', 'submitted')->first();

            if ($active !== null) {
                throw new BusinessValidationException('BID_ALREADY_SUBMITTED', 'This supplier already has a bid in. Withdraw it before the deadline to submit another.', ['bid' => ['One bid per supplier.']]);
            }

            $id = Ulid::generate()->toString();
            $sealed = $this->vault->seal(json_encode([
                'amount' => bcadd((string) $bid['amount'], '0', 2),
                'bid_security_form' => $bid['bid_security_form'] ?? null,
                'bid_security_amount' => isset($bid['bid_security_amount']) ? bcadd((string) $bid['bid_security_amount'], '0', 2) : null,
            ], JSON_THROW_ON_ERROR));

            $fileHashes = [];
            $fileRows = [];
            $disk = Storage::disk((string) config('bidding.sealed_disk'));

            foreach ($files as $index => $file) {
                $package = $this->vault->seal((string) file_get_contents($file->getRealPath() ?: ''));
                $key = $activity->id.'/'.$id.'/'.($index + 1).'.sealed';
                $disk->put($key, $package->ciphertext);
                $hash = hash('sha256', $package->ciphertext);
                $fileHashes[] = $hash;
                $fileRows[] = ['original_filename' => $this->uploadValidator->sanitizeFilename($file->getClientOriginalName()), 'object_key' => $key, 'ciphertext_sha256' => $hash, 'size_bytes' => $file->getSize() ?: 0];
            }

            $packageHash = hash('sha256', $sealed->ciphertext.'|'.implode('|', $fileHashes).'|'.$now->toIso8601String());

            $submission = BidSubmission::query()->create([
                'id' => $id,
                'procurement_activity_id' => $activity->id,
                'supplier_id' => $supplier->id,
                'supplier_account_id' => $account->id,
                'receipt_number' => $this->numbers->next('bidding.receipt', ['fiscal_year' => (string) $activity->fiscal_year]),
                'submitted_at' => $now,
                'custody_driver' => $sealed->driver,
                'key_reference' => $sealed->keyReference,
                'sealed_payload' => $sealed->ciphertext,
                'package_hash' => $packageHash,
                'documents_count' => count($files),
                'status' => 'submitted',
            ]);

            foreach ($fileRows as $row) {
                BidSubmissionFile::query()->create([...$row, 'bid_submission_id' => $id]);
            }

            // The audit trail never holds the amount.
            $this->records->audit($account, 'bidding.submission.received', 'procurement_activity', $activity->id, null, null, ['submission_id' => $id, 'receipt_number' => $submission->receipt_number, 'package_hash' => $packageHash, 'documents_count' => count($files)], null, $requestId);

            return $submission;
        });
    }

    public function withdraw(BidSubmission $submission, SupplierAccount $account, ?string $requestId): BidSubmission
    {
        if ($submission->supplier_id !== $account->supplier_id) {
            throw new ForbiddenApiException('FORBIDDEN', 'This bid belongs to another supplier.');
        }

        $activity = ProcurementActivity::query()->findOrFail($submission->procurement_activity_id);
        $deadline = $this->activities->eventAt($activity, 'deadline');

        if ($submission->status !== 'submitted' || $deadline === null || CarbonImmutable::instance($this->clock->now())->greaterThanOrEqualTo($deadline)) {
            throw new BusinessValidationException('BID_NOT_WITHDRAWABLE', 'A bid can be withdrawn only before the deadline.', ['bid' => ['The deadline has passed or the bid is not active.']]);
        }

        return DB::transaction(function () use ($submission, $account, $activity, $requestId): BidSubmission {
            $locked = BidSubmission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();
            $locked->status = 'withdrawn';
            $locked->withdrawn_at = $this->clock->now();
            $locked->save();
            $this->records->audit($account, 'bidding.submission.withdrawn', 'procurement_activity', $activity->id, null, null, ['submission_id' => $locked->id, 'receipt_number' => $locked->receipt_number], null, $requestId);

            return $locked;
        });
    }

    /**
     * Bid contents for staff after the authorised opening only, with the
     * permission and step-up (docs/10 §9). Before opening there is no path.
     *
     * @return array<string, mixed>
     */
    public function contents(BidSubmission $submission, User $actor, ?string $requestId): array
    {
        $activity = ProcurementActivity::query()->findOrFail($submission->procurement_activity_id);
        app(\App\Application\BAC\BacService::class)->authorizeOnActivity($actor, 'bidding.submission.access_after_opening', $activity, 'bidding');

        if ($submission->opened_at === null) {
            throw new ForbiddenApiException('BID_SEALED', 'This bid is sealed until the authorised opening.');
        }

        $this->stepUp->assertFor('bidding.submission.access_after_opening');
        $this->records->audit($actor, 'bidding.submission.contents_accessed', 'procurement_activity', $activity->id, $activity->office_id, null, ['submission_id' => $submission->id], null, $requestId);

        return [
            'id' => $submission->id,
            'receipt_number' => $submission->receipt_number,
            'supplier_id' => $submission->supplier_id,
            'amount_as_read' => (string) $submission->amount_as_read,
            'bid_security' => $submission->bid_security_form === null ? null : ['form' => $submission->bid_security_form, 'amount' => (string) $submission->bid_security_amount],
            'files' => $submission->files()->get(['id', 'original_filename', 'size_bytes', 'ciphertext_sha256'])->toArray(),
        ];
    }

    /** Decrypts one bid file for staff after opening. @return array{name: string, contents: string} */
    public function file(BidSubmission $submission, int $fileId, User $actor, ?string $requestId): array
    {
        $this->contents($submission, $actor, $requestId);
        $file = BidSubmissionFile::query()->where('bid_submission_id', $submission->id)->findOrFail($fileId);
        $ciphertext = Storage::disk((string) config('bidding.sealed_disk'))->get($file->object_key);

        return ['name' => $file->original_filename, 'contents' => $this->vault->open(new SealedPackage($submission->custody_driver, $submission->key_reference, (string) $ciphertext))];
    }

    /**
     * Called by the opening only: unseals every bid still in and writes the
     * amounts as read. Returns the readings for the opening record.
     *
     * @return list<array<string, mixed>>
     */
    public function unsealAll(ProcurementActivity $activity, \DateTimeInterface $openedAt): array
    {
        $readings = [];

        foreach (BidSubmission::query()->where('procurement_activity_id', $activity->id)->where('status', 'submitted')->orderBy('submitted_at')->lockForUpdate()->get() as $submission) {
            $content = json_decode($this->vault->open(new SealedPackage($submission->custody_driver, $submission->key_reference, $submission->sealed_payload)), true, 512, JSON_THROW_ON_ERROR);
            $submission->opened_at = $openedAt;
            $submission->amount_as_read = $content['amount'];
            $submission->bid_security_form = $content['bid_security_form'];
            $submission->bid_security_amount = $content['bid_security_amount'];
            $submission->status = 'opened';
            $submission->save();

            $readings[] = [
                'submission_id' => $submission->id,
                'supplier_id' => $submission->supplier_id,
                'receipt_number' => $submission->receipt_number,
                'submitted_at' => $submission->submitted_at->toIso8601String(),
                'amount_as_read' => $content['amount'],
                'bid_security' => $content['bid_security_form'] === null ? null : ['form' => $content['bid_security_form'], 'amount' => $content['bid_security_amount']],
                'documents_count' => $submission->documents_count,
                'package_hash' => $submission->package_hash,
            ];
        }

        return $readings;
    }
}

<?php

declare(strict_types=1);

namespace App\Application\Budget;

use App\Application\Identity\AuthorizationPipeline;
use App\Application\Identity\StepUp\StepUpGuard;
use App\Application\Planning\PlanningContentHasher;
use App\Application\Policy\NumberGenerator;
use App\Application\Procurement\ProcurementRecords;
use App\Models\Caf;
use App\Models\Fund;
use App\Models\ProcurementActivity;
use App\Models\PurchaseRequest;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

/**
 * FR-PRC-008 / FR-PRC-009. The Certificate of Availability of Funds sits in
 * the Budget context, as open item 4 recommends. The Budget Officer prepares
 * it from an approved Purchase Request and issues it with step-up: issuing
 * numbers it, locks the amount (database trigger) and turns the PR's
 * reservation into a commitment. An issued CAF is changed only by being
 * superseded through the authorised process. The official CAF layout is
 * open item 24, so the printable output is the structured record only.
 */
final class CafService
{
    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly StepUpGuard $stepUp,
        private readonly ProcurementRecords $records,
        private readonly NumberGenerator $numbers,
        private readonly ProcurementLedger $ledger,
        private readonly PlanningContentHasher $hasher,
        private readonly Clock $clock,
    ) {}

    public function prepare(PurchaseRequest $pr, string $objectOfExpenditure, ?string $purpose, User $actor, ?string $requestId, ?string $supersedesId = null, ?string $reason = null): Caf
    {
        $this->authorization->authorize($actor, 'budget.caf.prepare', $pr->office_id, 'budget');

        if ($pr->workflowInstance->current_state !== 'approved') {
            throw new BusinessValidationException('CAF_PR_NOT_APPROVED', 'A CAF is prepared only for an approved Purchase Request.', ['purchase_request' => ['The Purchase Request is '.$pr->workflowInstance->current_state.'.']]);
        }

        return DB::transaction(function () use ($pr, $objectOfExpenditure, $purpose, $actor, $requestId, $supersedesId, $reason): Caf {
            PurchaseRequest::query()->whereKey($pr->id)->lockForUpdate()->firstOrFail();

            $open = Caf::query()->where('purchase_request_id', $pr->id)->whereIn('status', ['prepared', 'issued'])->first();

            if ($open !== null) {
                throw new BusinessValidationException('CAF_ALREADY_EXISTS', 'This Purchase Request already has a '.$open->status.' CAF.', ['caf' => ['Supersede the issued CAF to replace it.']]);
            }

            $caf = Caf::query()->create([
                'id' => Ulid::generate()->toString(),
                'fiscal_year' => $pr->fiscal_year,
                'purchase_request_id' => $pr->id,
                'office_id' => $pr->office_id,
                'division_id' => $pr->division_id,
                'fund_id' => (string) $pr->fund_id,
                'object_of_expenditure' => $objectOfExpenditure,
                'amount' => ProcurementRecords::money($pr->total),
                'purpose' => $purpose ?? $pr->purpose,
                'status' => 'prepared',
                'prepared_by' => $actor->id,
                'prepared_at' => $this->clock->now(),
                'supersedes_id' => $supersedesId,
                'supersession_reason' => $reason,
                'record_version' => 1,
            ]);

            $this->records->audit($actor, 'budget.caf.prepared', 'caf', $caf->id, $caf->office_id, null, ['purchase_request_id' => $pr->id, 'amount' => (string) $caf->amount, 'supersedes_id' => $supersedesId], $reason, $requestId);

            return $caf;
        });
    }

    public function issue(Caf $caf, User $actor, ?string $ifMatch, ?string $requestId): Caf
    {
        $this->authorization->authorize($actor, 'budget.caf.issue', $caf->office_id, 'budget');
        $this->stepUp->assertFor('budget.caf.issue');

        return DB::transaction(function () use ($caf, $actor, $ifMatch, $requestId): Caf {
            $locked = Caf::query()->whereKey($caf->id)->lockForUpdate()->firstOrFail();
            $pr = PurchaseRequest::query()->with('workflowInstance')->whereKey($locked->purchase_request_id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== 'prepared') {
                throw new BusinessValidationException('INVALID_TRANSITION', 'Only a prepared CAF can be issued.', ['caf' => ['The CAF is '.$locked->status.'.']]);
            }

            if ($pr->workflowInstance->current_state !== 'approved') {
                throw new BusinessValidationException('CAF_PR_NOT_APPROVED', 'The Purchase Request is no longer approved.', ['purchase_request' => ['It is '.$pr->workflowInstance->current_state.'.']]);
            }

            if (! Fund::query()->whereKey($locked->fund_id)->where('status', '!=', 'draft')->exists()) {
                throw new BusinessValidationException('CAF_FUND_NOT_RECORDED', 'The fund of this CAF is not a recorded fund.', ['fund_id' => ['Record the fund first.']]);
            }

            $this->records->bump($locked, $ifMatch);
            $reserved = $this->ledger->heldBy('purchase_request_id', $pr->id, [ProcurementLedger::RESERVATION, ProcurementLedger::RESERVATION_RELEASE]);

            if (bccomp($reserved, '0', 2) > 0) {
                $this->ledger->post(ProcurementLedger::RESERVATION_RELEASE, (int) $locked->fiscal_year, $locked->fund_id, (int) $locked->division_id, bcmul($reserved, '-1', 2), $pr->business_number.' — reservation converted to CAF commitment', $actor, $pr->id, $locked->id);
            }

            $locked->business_number = $this->numbers->next('budget.caf', ['fiscal_year' => (string) $locked->fiscal_year]);
            $this->ledger->post(ProcurementLedger::COMMITMENT, (int) $locked->fiscal_year, $locked->fund_id, (int) $locked->division_id, ProcurementRecords::money($locked->amount), $locked->business_number.' — '.$pr->business_number, $actor, $pr->id, $locked->id);

            $locked->status = 'issued';
            $locked->issued_by = $actor->id;
            $locked->issued_at = $this->clock->now();
            $locked->content_hash = $this->hasher->hash($this->printable($locked, $pr));
            $locked->save();

            // A replacement CAF takes over the activity that the superseded one funded.
            if ($locked->supersedes_id !== null) {
                ProcurementActivity::query()->where('caf_id', $locked->supersedes_id)->update(['caf_id' => $locked->id]);
            }

            $this->records->audit($actor, 'budget.caf.issued', 'caf', $locked->id, $locked->office_id, ['status' => 'prepared'], ['status' => 'issued', 'business_number' => $locked->business_number, 'amount' => (string) $locked->amount, 'content_hash' => $locked->content_hash], null, $requestId);

            return $locked;
        });
    }

    /** Supersedes an issued CAF: releases its commitment and prepares the replacement. */
    public function supersede(Caf $caf, string $reason, string $objectOfExpenditure, User $actor, ?string $requestId): Caf
    {
        $this->authorization->authorize($actor, 'budget.caf.supersede', $caf->office_id, 'budget');

        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A reason is required for this action.', ['reason' => ['Say why the CAF is superseded.']]);
        }

        return DB::transaction(function () use ($caf, $reason, $objectOfExpenditure, $actor, $requestId): Caf {
            $locked = Caf::query()->whereKey($caf->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== 'issued') {
                throw new BusinessValidationException('INVALID_TRANSITION', 'Only an issued CAF can be superseded.', ['caf' => ['The CAF is '.$locked->status.'.']]);
            }

            $activity = ProcurementActivity::query()->with('workflowInstance')->where('caf_id', $locked->id)->first();

            if ($activity !== null && in_array($activity->workflowInstance->current_state, ['hope_approved', 'noa_issued', 'contracted', 'ntp_issued', 'closed'], true)) {
                throw new BusinessValidationException('CAF_IN_USE_BY_AWARD', 'The CAF funds an approved award and cannot be superseded here.', ['caf' => ['The award stage has passed.']]);
            }

            $this->releaseCommitment($locked, $actor, 'superseded: '.$reason);
            $locked->status = 'superseded';
            $locked->superseded_at = $this->clock->now();
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();
            $this->records->audit($actor, 'budget.caf.superseded', 'caf', $locked->id, $locked->office_id, ['status' => 'issued'], ['status' => 'superseded'], $reason, $requestId);

            $pr = PurchaseRequest::query()->with('workflowInstance')->findOrFail($locked->purchase_request_id);

            return $this->prepare($pr, $objectOfExpenditure, $locked->purpose, $actor, $requestId, $locked->id, $reason);
        });
    }

    /** Releases whatever the CAF still commits (cancellation or supersession). */
    public function releaseCommitment(Caf $caf, User $actor, string $why): void
    {
        $held = $this->ledger->heldBy('caf_id', $caf->id, [ProcurementLedger::COMMITMENT, ProcurementLedger::COMMITMENT_RELEASE]);

        if (bccomp($held, '0', 2) > 0) {
            $this->ledger->post(ProcurementLedger::COMMITMENT_RELEASE, (int) $caf->fiscal_year, $caf->fund_id, (int) $caf->division_id, bcmul($held, '-1', 2), $caf->business_number.' — released ('.$why.')', $actor, $caf->purchase_request_id, $caf->id);
            $caf->released_at = $this->clock->now();
            $caf->save();
        }
    }

    /** @return array<string, mixed> the structured printable CAF (FR-PRC-008) */
    public function printable(Caf $caf, ?PurchaseRequest $pr = null): array
    {
        $pr ??= PurchaseRequest::query()->findOrFail($caf->purchase_request_id);
        $fund = Fund::query()->find($caf->fund_id);

        return [
            'caf_id' => $caf->id,
            'number' => $caf->business_number,
            'fiscal_year' => $caf->fiscal_year,
            'purchase_request' => $pr->business_number,
            'purpose' => $caf->purpose,
            'object_of_expenditure' => $caf->object_of_expenditure,
            'fund' => $fund === null ? null : ['number' => $fund->business_number, 'title' => $fund->title, 'class' => $fund->class_code, 'legal_basis' => $fund->legal_basis, 'allotment_ref' => $fund->allotment_ref],
            'amount' => (string) $caf->amount,
            'issued_at' => $caf->issued_at?->toIso8601String(),
            'issued_by' => $caf->issued_by,
        ];
    }

    public function print(Caf $caf, User $actor, ?string $requestId): array
    {
        $this->authorization->authorize($actor, 'budget.caf.print', $caf->office_id, 'budget');

        if ($caf->status !== 'issued') {
            throw new BusinessValidationException('CAF_NOT_ISSUED', 'Only an issued CAF can be printed.', ['caf' => ['Issue it first.']]);
        }

        $this->records->audit($actor, 'budget.caf.printed', 'caf', $caf->id, $caf->office_id, null, ['number' => $caf->business_number], null, $requestId);

        return [...$this->printable($caf), 'content_hash' => $caf->content_hash, 'layout' => 'The official CAF form layout is not configured yet (decision register, open item 24).'];
    }

    /** The valid (issued) CAF of an activity, if any. */
    public function validFor(ProcurementActivity $activity): ?Caf
    {
        return Caf::query()->whereKey($activity->caf_id)->where('status', 'issued')->first();
    }

    public function find(string $id): Caf
    {
        return Caf::query()->findOrFail($id);
    }
}

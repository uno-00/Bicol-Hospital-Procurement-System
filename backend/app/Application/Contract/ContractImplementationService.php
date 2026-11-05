<?php

declare(strict_types=1);

namespace App\Application\Contract;

use App\Application\BAC\BacService;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningPolicyReader;
use App\Application\Procurement\ProcurementRecords;
use App\Models\Contract;
use App\Models\ContractAcceptance;
use App\Models\ContractCloseout;
use App\Models\ContractDelivery;
use App\Models\ContractInspection;
use App\Models\ContractMilestone;
use App\Models\ContractPayment;
use App\Models\ContractPaymentEvent;
use App\Models\ContractRating;
use App\Models\ContractVariation;
use App\Models\ContractVersion;
use App\Models\ProcurementActivity;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

/**
 * Phase 6 (FR-CON-004 to FR-CON-009), after the Notice to Proceed:
 * - milestones with due dates and responsible parties;
 * - deliveries, each inspected and then accepted or rejected by a person;
 * - variations, recorded with the approving authority's reference; a signed
 *   contract is never edited, so each variation creates a contract version
 *   (allowable conditions and authority are open items 11 and 12);
 * - payment tracking from accounting evidence; BPMS never claims a bank
 *   disbursement (no integration exists);
 * - close-out once every delivery and milestone is accepted;
 * - supplier ratings under the configured method (policy contract.performance_rating).
 */
final class ContractImplementationService
{
    public const RATING_POLICY = 'contract.performance_rating';

    public const PAYMENT_STATUSES = ['processing', 'voucher_prepared', 'paid_recorded'];

    public const VARIATION_TYPES = ['time_extension', 'variation_order', 'scope_clarification'];

    private const ACTIVE = ['ntp_issued', 'implementing', 'completed'];

    private const INSPECTOR_PERMISSIONS = ['contract.delivery.record', 'contract.inspection.record', 'contract.acceptance.decide'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly BacService $bac,
        private readonly PlanningPolicyReader $policies,
        private readonly ProcurementRecords $records,
        private readonly Clock $clock,
    ) {}

    /* ---------------------------------------------------- Milestones */

    /** @param  array{title: string, deliverable: string, due_on: string, responsible?: string}  $data */
    public function addMilestone(Contract $contract, array $data, User $actor, ?string $requestId): ContractMilestone
    {
        $this->authorize($actor, 'contract.milestone.manage', $contract);
        $this->assertStatus($contract, ['signed', ...self::ACTIVE]);

        return DB::transaction(function () use ($contract, $data, $actor, $requestId): ContractMilestone {
            Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();
            $milestone = ContractMilestone::query()->create([
                'id' => Ulid::generate()->toString(), 'contract_id' => $contract->id,
                'sequence' => (int) ContractMilestone::query()->where('contract_id', $contract->id)->max('sequence') + 1,
                'title' => $data['title'], 'deliverable' => $data['deliverable'], 'due_on' => $data['due_on'],
                'responsible' => $data['responsible'] ?? '', 'status' => 'pending', 'created_by' => $actor->id,
            ]);
            $this->audit($actor, 'contract.milestone.added', $contract, null, ['milestone_id' => $milestone->id, 'title' => $milestone->title, 'due_on' => $data['due_on']], null, $requestId);

            return $milestone;
        });
    }

    /* -------------------------------------------- Deliveries and QA */

    public function recordDelivery(Contract $contract, ?string $milestoneId, string $reference, string $deliveredOn, string $description, User $actor, ?string $requestId): ContractDelivery
    {
        $this->authorize($actor, 'contract.delivery.record', $contract);
        $this->assertStatus($contract, self::ACTIVE);

        if ($milestoneId !== null && ! ContractMilestone::query()->whereKey($milestoneId)->where('contract_id', $contract->id)->exists()) {
            throw new BusinessValidationException('MILESTONE_UNKNOWN', 'The milestone is not part of this contract.', ['milestone_id' => ['Choose a milestone of this contract.']]);
        }

        return DB::transaction(function () use ($contract, $milestoneId, $reference, $deliveredOn, $description, $actor, $requestId): ContractDelivery {
            $locked = Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();
            $delivery = ContractDelivery::query()->create([
                'id' => Ulid::generate()->toString(), 'contract_id' => $contract->id, 'contract_milestone_id' => $milestoneId,
                'reference' => $reference, 'delivered_on' => $deliveredOn, 'description' => $description, 'status' => 'for_inspection', 'recorded_by' => $actor->id,
            ]);

            if ($milestoneId !== null) {
                ContractMilestone::query()->whereKey($milestoneId)->update(['status' => 'delivered']);
            }

            if ($locked->status === 'ntp_issued') {
                $locked->status = 'implementing';
                $locked->record_version = (int) $locked->record_version + 1;
                $locked->save();
            }

            $this->audit($actor, 'contract.delivery.recorded', $contract, null, ['delivery_id' => $delivery->id, 'reference' => $reference, 'milestone_id' => $milestoneId], null, $requestId);

            return $delivery;
        });
    }

    public function recordInspection(ContractDelivery $delivery, string $result, string $findings, string $inspectedOn, User $actor, ?string $requestId): ContractInspection
    {
        $contract = Contract::query()->findOrFail($delivery->contract_id);
        $this->authorize($actor, 'contract.inspection.record', $contract);

        if (! in_array($result, ['passed', 'failed', 'partial'], true) || trim($findings) === '') {
            throw new BusinessValidationException('INSPECTION_INVALID', 'Record passed, failed or partial, with the findings.', ['result' => ['passed', 'failed', 'partial']]);
        }

        if ($delivery->status !== 'for_inspection') {
            throw new BusinessValidationException('DELIVERY_NOT_FOR_INSPECTION', 'This delivery is already '.$delivery->status.'.', ['delivery' => ['Not awaiting inspection.']]);
        }

        return DB::transaction(function () use ($delivery, $contract, $result, $findings, $inspectedOn, $actor, $requestId): ContractInspection {
            $locked = ContractDelivery::query()->whereKey($delivery->id)->lockForUpdate()->firstOrFail();
            $row = ContractInspection::query()->create(['contract_delivery_id' => $locked->id, 'inspected_on' => $inspectedOn, 'result' => $result, 'findings' => $findings, 'inspected_by' => $actor->id, 'recorded_at' => $this->clock->now()]);
            $locked->status = 'inspected';
            $locked->save();
            $this->audit($actor, 'contract.inspection.recorded', $contract, null, ['delivery_id' => $locked->id, 'result' => $result], $findings, $requestId);

            return $row;
        });
    }

    public function decideAcceptance(ContractDelivery $delivery, string $decision, ?string $reason, User $actor, ?string $requestId): ContractAcceptance
    {
        $contract = Contract::query()->findOrFail($delivery->contract_id);
        $this->authorize($actor, 'contract.acceptance.decide', $contract);

        if (! in_array($decision, ['accepted', 'rejected'], true)) {
            throw new BusinessValidationException('ACCEPTANCE_INVALID', 'Use accepted or rejected.', ['decision' => ['accepted', 'rejected']]);
        }

        if ($decision === 'rejected' && trim((string) $reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A rejection needs its grounds.', ['reason' => ['State the deficiencies.']]);
        }

        if ($delivery->status !== 'inspected') {
            throw new BusinessValidationException('DELIVERY_NOT_INSPECTED', 'A delivery is accepted or rejected after its inspection is recorded.', ['delivery' => ['It is '.$delivery->status.'.']]);
        }

        return DB::transaction(function () use ($delivery, $contract, $decision, $reason, $actor, $requestId): ContractAcceptance {
            $locked = ContractDelivery::query()->whereKey($delivery->id)->lockForUpdate()->firstOrFail();
            $row = ContractAcceptance::query()->create(['contract_delivery_id' => $locked->id, 'decision' => $decision, 'reason' => $reason, 'decided_by' => $actor->id, 'decided_at' => $this->clock->now()]);
            $locked->status = $decision;
            $locked->save();

            if ($locked->contract_milestone_id !== null) {
                ContractMilestone::query()->whereKey($locked->contract_milestone_id)->update(['status' => $decision === 'accepted' ? 'accepted' : 'pending']);
            }

            $this->refreshCompletion($contract);
            $this->audit($actor, 'contract.delivery.'.$decision, $contract, null, ['delivery_id' => $locked->id], $reason, $requestId);

            return $row;
        });
    }

    /* ---------------------------------------------------- Variations */

    public function recordVariation(Contract $contract, string $type, string $description, string $amountChange, int $daysChange, string $authorityReference, string $reason, User $actor, ?string $requestId, bool $hopeApproved = false): ContractVariation
    {
        $this->authorize($actor, 'contract.variation.record', $contract);
        $this->assertStatus($contract, ['signed', ...self::ACTIVE]);

        if (! in_array($type, self::VARIATION_TYPES, true)) {
            throw new BusinessValidationException('VARIATION_TYPE_UNKNOWN', 'Unknown variation type.', ['type' => self::VARIATION_TYPES]);
        }

        if (trim($authorityReference) === '' || trim($reason) === '') {
            throw new BusinessValidationException('VARIATION_AUTHORITY_REQUIRED', 'Record the approving authority\'s reference and the reason.', ['authority_reference' => ['Required.'], 'reason' => ['Required.']]);
        }

        if ($type === 'time_extension' && $daysChange <= 0) {
            throw new BusinessValidationException('VARIATION_DAYS_REQUIRED', 'A time extension adds days.', ['days_change' => ['Give the number of days.']]);
        }

        if ($type === 'scope_clarification' && (bccomp($amountChange, '0', 2) !== 0 || $daysChange !== 0)) {
            throw new BusinessValidationException('VARIATION_INVALID', 'A scope clarification changes neither the amount nor the time.', ['type' => ['Use variation_order or time_extension.']]);
        }

        return DB::transaction(function () use ($contract, $type, $description, $amountChange, $daysChange, $authorityReference, $reason, $actor, $requestId, $hopeApproved): ContractVariation {
            Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();
            $this->assertWithinVariationLimit($contract, $amountChange, $hopeApproved);
            $current = $this->currentTerms($contract);
            $newAmount = bcadd($current['amount'], $amountChange, 2);

            if (bccomp($newAmount, '0', 2) <= 0) {
                throw new BusinessValidationException('VARIATION_AMOUNT_INVALID', 'The contract amount cannot fall to zero or below.', ['amount_change' => ['Check the amount.']]);
            }

            $variation = ContractVariation::query()->create([
                'id' => Ulid::generate()->toString(), 'contract_id' => $contract->id, 'variation_type' => $type, 'description' => $description,
                'amount_change' => $amountChange, 'days_change' => $daysChange, 'authority_reference' => $authorityReference, 'reason' => $reason,
                'hope_approved' => $hopeApproved, 'recorded_by' => $actor->id, 'recorded_at' => $this->clock->now(),
            ]);

            $due = $current['completion_due_on'];

            if ($daysChange !== 0 && $due !== null) {
                $due = \Carbon\CarbonImmutable::parse($due)->addDays($daysChange)->toDateString();
            }

            ContractVersion::query()->create([
                'contract_id' => $contract->id, 'version' => $current['version'] + 1, 'amount' => $newAmount, 'completion_due_on' => $due,
                'contract_variation_id' => $variation->id, 'reason' => $reason, 'recorded_by' => $actor->id, 'recorded_at' => $this->clock->now(),
            ]);
            $this->audit($actor, 'contract.variation.recorded', $contract, ['amount' => $current['amount'], 'completion_due_on' => $current['completion_due_on']], ['variation_id' => $variation->id, 'type' => $type, 'amount' => $newAmount, 'completion_due_on' => $due, 'authority_reference' => $authorityReference], $reason, $requestId);

            return $variation;
        });
    }

    /**
     * IRR Sec. 71.1.1 (Goods) and 71.2.1 (Infrastructure): the cumulative increases may not exceed 10% of
     * the original contract price; the HoPE may approve up to 20%. Decreases and time-only changes are not
     * counted. Nothing is checked while the rule is not loaded, or for a kind of procurement it does not cover.
     */
    private function assertWithinVariationLimit(Contract $contract, string $amountChange, bool $hopeApproved): void
    {
        $policy = $this->policies->activeVersion('contract.variation_limit');

        if ($policy === null || bccomp($amountChange, '0', 2) <= 0) {
            return;
        }

        $rules = $this->policies->rules($policy);
        $kind = ProcurementRecords::kindOf(ProcurementActivity::query()->whereKey($contract->procurement_activity_id)->value('category'));

        if (! in_array($kind, (array) ($rules['applies_to'] ?? []), true)) {
            return;
        }

        $original = ProcurementRecords::money($contract->amount);
        $earlier = ContractVariation::query()->where('contract_id', $contract->id)->where('amount_change', '>', 0)->pluck('amount_change')
            ->reduce(static fn (string $sum, $change): string => bcadd($sum, (string) $change, 2), '0.00');
        $increase = bcadd($earlier, $amountChange, 2);
        // Compared exactly: a centavo over the limit is over it.
        $percent = bcdiv(bcmul($increase, '100', 6), $original, 6);
        $base = (string) ($rules['base_percent'] ?? '10');
        $ceiling = (string) ($rules['hope_max_percent'] ?? '20');

        if (bccomp($percent, $ceiling, 6) > 0) {
            throw new BusinessValidationException('VARIATION_ABOVE_LIMIT', sprintf('The increases would total %.2f%% of the original contract price; the limit is %s%% even with the HoPE\'s approval (IRR Sec. 71.1.1 and 71.2.1).', $percent, $ceiling), ['amount_change' => ['At most '.number_format((float) bcsub(bcdiv(bcmul($original, $ceiling, 4), '100', 2), $earlier, 2), 2).'.']]);
        }

        if (bccomp($percent, $base, 6) > 0 && ! $hopeApproved) {
            throw new BusinessValidationException('VARIATION_NEEDS_HOPE', sprintf('The increases would total %.2f%% of the original contract price. Beyond %s%%, up to %s%%, the HoPE must approve it (IRR Sec. 71.1.1 and 71.2.1). Record the HoPE\'s approval.', $percent, $base, $ceiling), ['hope_approved' => ['The HoPE\'s approval is required.']]);
        }
    }

    /** @return array{version: int, amount: string, completion_due_on: ?string} the terms in force */
    public function currentTerms(Contract $contract): array
    {
        $latest = ContractVersion::query()->where('contract_id', $contract->id)->orderByDesc('version')->first();

        return $latest === null
            ? ['version' => 1, 'amount' => ProcurementRecords::money($contract->amount), 'completion_due_on' => $contract->completion_due_on?->format('Y-m-d')]
            : ['version' => (int) $latest->version, 'amount' => ProcurementRecords::money($latest->amount), 'completion_due_on' => $latest->completion_due_on === null ? null : \Carbon\CarbonImmutable::parse($latest->completion_due_on)->toDateString()];
    }

    /* ------------------------------------------------------ Payments */

    public function recordPayment(Contract $contract, ?string $deliveryId, string $reference, string $amount, string $evidenceReference, User $actor, ?string $requestId): ContractPayment
    {
        $this->authorize($actor, 'contract.payment.track', $contract);
        $this->assertStatus($contract, [...self::ACTIVE, 'closed']);

        if ($deliveryId !== null && ! ContractDelivery::query()->whereKey($deliveryId)->where('contract_id', $contract->id)->where('status', 'accepted')->exists()) {
            throw new BusinessValidationException('DELIVERY_NOT_ACCEPTED', 'Payments are tracked against an accepted delivery of this contract.', ['delivery_id' => ['Choose an accepted delivery.']]);
        }

        return DB::transaction(function () use ($contract, $deliveryId, $reference, $amount, $evidenceReference, $actor, $requestId): ContractPayment {
            Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();
            $tracked = ContractPayment::query()->where('contract_id', $contract->id)->pluck('amount')->reduce(static fn (string $c, $a): string => bcadd($c, (string) $a, 2), '0.00');
            $limit = $this->currentTerms($contract)['amount'];

            if (bccomp(bcadd($tracked, ProcurementRecords::money($amount), 2), $limit, 2) > 0) {
                throw new BusinessValidationException('PAYMENT_EXCEEDS_CONTRACT', sprintf('Payments would exceed the contract amount of %s.', number_format((float) $limit, 2)), ['amount' => ['Check the amount.']]);
            }

            $payment = ContractPayment::query()->create(['id' => Ulid::generate()->toString(), 'contract_id' => $contract->id, 'contract_delivery_id' => $deliveryId, 'reference' => $reference, 'amount' => $amount, 'status' => 'processing', 'created_by' => $actor->id]);
            ContractPaymentEvent::query()->create(['contract_payment_id' => $payment->id, 'status' => 'processing', 'evidence_reference' => $evidenceReference, 'recorded_by' => $actor->id, 'recorded_at' => $this->clock->now()]);
            $this->audit($actor, 'contract.payment.tracked', $contract, null, ['payment_id' => $payment->id, 'reference' => $reference, 'amount' => (string) $payment->amount, 'disbursed_by_bpms' => false], null, $requestId);

            return $payment;
        });
    }

    /** Moves a payment forward only, each step with the evidence it rests on. */
    public function updatePayment(ContractPayment $payment, string $status, string $evidenceReference, ?string $note, User $actor, ?string $requestId): ContractPayment
    {
        $contract = Contract::query()->findOrFail($payment->contract_id);
        $this->authorize($actor, 'contract.payment.track', $contract);
        $from = array_search($payment->status, self::PAYMENT_STATUSES, true);
        $to = array_search($status, self::PAYMENT_STATUSES, true);

        if ($to === false || $from === false || $to <= $from || trim($evidenceReference) === '') {
            throw new BusinessValidationException('PAYMENT_STATUS_INVALID', 'A payment moves forward (processing, voucher_prepared, paid_recorded) with an evidence reference.', ['status' => self::PAYMENT_STATUSES]);
        }

        return DB::transaction(function () use ($payment, $contract, $status, $evidenceReference, $note, $actor, $requestId): ContractPayment {
            $locked = ContractPayment::query()->whereKey($payment->id)->lockForUpdate()->firstOrFail();
            ContractPaymentEvent::query()->create(['contract_payment_id' => $locked->id, 'status' => $status, 'evidence_reference' => $evidenceReference, 'note' => $note, 'recorded_by' => $actor->id, 'recorded_at' => $this->clock->now()]);
            $old = $locked->status;
            $locked->status = $status;
            $locked->save();
            $this->audit($actor, 'contract.payment.status_recorded', $contract, ['status' => $old], ['payment_id' => $locked->id, 'status' => $status, 'evidence_reference' => $evidenceReference, 'disbursed_by_bpms' => false], $note, $requestId);

            return $locked;
        });
    }

    /* ----------------------------------------------- Close-out, rating */

    /** @param  list<string>|null  $checklist  the codes of the close-out checklist items confirmed */
    public function closeOut(Contract $contract, string $evidenceReference, string $remarks, User $actor, ?string $requestId, ?string $warrantyKind = null, ?string $retentionPercent = null, ?array $checklist = null): ContractCloseout
    {
        $this->authorize($actor, 'contract.closeout.record', $contract);
        $this->assertStatus($contract, ['completed']);

        if (trim($evidenceReference) === '' || trim($remarks) === '') {
            throw new BusinessValidationException('CLOSEOUT_EVIDENCE_REQUIRED', 'Close-out needs the completion evidence reference and remarks.', ['evidence_reference' => ['Required.']]);
        }

        $warranty = $this->warrantyTerms($contract, $warrantyKind, $retentionPercent);
        $confirmed = $this->checklistConfirmed($checklist);

        return DB::transaction(function () use ($contract, $evidenceReference, $remarks, $actor, $requestId, $warranty, $confirmed): ContractCloseout {
            $locked = Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();
            $row = ContractCloseout::query()->create(['contract_id' => $locked->id, 'evidence_reference' => $evidenceReference, 'remarks' => $remarks, 'recorded_by' => $actor->id, 'recorded_at' => $this->clock->now(), ...$warranty, 'checklist' => $confirmed]);
            $locked->status = 'closed';
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();
            $this->audit($actor, 'contract.closed', $contract, ['status' => 'completed'], ['status' => 'closed', 'evidence_reference' => $evidenceReference], $remarks, $requestId);

            return $row;
        });
    }

    /**
     * The close-out checklist (BRHMC setting `contract.closeout_checklist`): every item confirmed, or the
     * close-out is refused. No checklist in force: nothing is asked.
     *
     * @param  list<string>|null  $checklist
     * @return list<string>|null
     */
    private function checklistConfirmed(?array $checklist): ?array
    {
        $policy = $this->policies->activeVersion('contract.closeout_checklist');

        if ($policy === null) {
            return null;
        }

        $items = (array) ($this->policies->rules($policy)['items'] ?? []);
        $missing = array_values(array_diff(array_keys($items), $checklist ?? []));

        if ($missing !== []) {
            throw new BusinessValidationException('CLOSEOUT_CHECKLIST_INCOMPLETE', 'Confirm every close-out checklist item: '.implode('; ', array_map(static fn (string $code): string => (string) $items[$code], $missing)).'.', ['checklist' => $missing]);
        }

        return array_keys($items);
    }

    /**
     * IRR Sec. 90.1 for Goods, once `contract.warranty` is loaded: the kind (expendable or non-expendable)
     * is required; the warranty runs at least 3 months or 1 year from the last accepted delivery; retention
     * is 1% to 5%, 1% when not stated. Infrastructure and Consulting are not covered by Sec. 90.1 here.
     *
     * @return array{warranty_kind?: string, warranty_until?: string, retention_percent?: string}
     */
    private function warrantyTerms(Contract $contract, ?string $kind, ?string $retention): array
    {
        $policy = $this->policies->activeVersion('contract.warranty');

        if ($policy === null || ProcurementRecords::kindOf(ProcurementActivity::query()->whereKey($contract->procurement_activity_id)->value('category')) !== 'goods') {
            return [];
        }

        $rules = $this->policies->rules($policy);

        if (! in_array($kind, ['expendable', 'non_expendable'], true)) {
            throw new BusinessValidationException('WARRANTY_KIND_REQUIRED', 'State whether the goods are expendable or non-expendable supplies: the warranty is at least 3 months or 1 year after acceptance (IRR Sec. 90.1).', ['warranty_kind' => ['expendable', 'non_expendable']]);
        }

        $percent = ProcurementRecords::money($retention === null || $retention === '' ? (string) ($rules['retention_default_percent'] ?? '1') : $retention);

        if (bccomp($percent, (string) ($rules['retention_min_percent'] ?? '1'), 2) < 0 || bccomp($percent, (string) ($rules['retention_max_percent'] ?? '5'), 2) > 0) {
            throw new BusinessValidationException('RETENTION_OUT_OF_RANGE', 'Retention money or the special bank guarantee is 1% to 5% (IRR Sec. 90.1).', ['retention_percent' => ['Between 1 and 5.']]);
        }

        $accepted = ContractAcceptance::query()->whereIn('contract_delivery_id', ContractDelivery::query()->where('contract_id', $contract->id)->pluck('id'))->where('decision', 'accepted')->max('decided_at');
        $from = \Carbon\CarbonImmutable::parse($accepted ?? $this->clock->now())->setTimezone('Asia/Manila');
        $months = $kind === 'expendable' ? (int) ($rules['expendable_months'] ?? 3) : (int) ($rules['non_expendable_months'] ?? 12);

        return ['warranty_kind' => $kind, 'warranty_until' => $from->addMonths($months)->format('Y-m-d'), 'retention_percent' => $percent];
    }

    /** @param  array<string, int|float>  $scores  criterion => score */
    public function rate(Contract $contract, array $scores, string $remarks, User $actor, ?string $requestId): ContractRating
    {
        $this->authorize($actor, 'contract.performance.rate', $contract);
        $this->assertStatus($contract, ['completed', 'closed']);
        $policy = $this->policies->activeVersion(self::RATING_POLICY);

        if ($policy === null) {
            throw new BusinessValidationException('RATING_METHOD_NOT_CONFIGURED', 'The supplier performance rating method is not configured and validated yet (FR-CON-009).', ['rating' => ['Ask for the rating method to be configured.']]);
        }

        $rules = $this->policies->rules($policy);
        $criteria = is_array($rules['criteria'] ?? null) ? $rules['criteria'] : [];
        $max = (float) ($rules['scale_max'] ?? 0);

        if ($criteria === [] || $max <= 0) {
            throw new BusinessValidationException('RATING_METHOD_INCOMPLETE', 'The configured rating method lists no criteria or scale.', ['rating' => ['Complete the rating method.']]);
        }

        foreach ($criteria as $criterion) {
            if (! isset($scores[$criterion]) || ! is_numeric($scores[$criterion]) || $scores[$criterion] < 0 || $scores[$criterion] > $max) {
                throw new BusinessValidationException('RATING_SCORES_INVALID', sprintf('Score every criterion from 0 to %s.', $max), ['scores' => $criteria]);
            }
        }

        return DB::transaction(function () use ($contract, $scores, $criteria, $remarks, $policy, $actor, $requestId): ContractRating {
            $kept = array_intersect_key($scores, array_flip($criteria));
            $overall = number_format(array_sum($kept) / count($kept), 2, '.', '');
            $row = ContractRating::query()->create(['contract_id' => $contract->id, 'supplier_id' => $contract->supplier_id, 'scores' => $kept, 'overall' => $overall, 'remarks' => $remarks, 'legal_policy_version_id' => $policy->id, 'rated_by' => $actor->id, 'rated_at' => $this->clock->now()]);
            $this->audit($actor, 'contract.performance.rated', $contract, null, ['overall' => $overall, 'scores' => $kept, 'method' => $policy->legal_source], $remarks, $requestId);

            return $row;
        });
    }

    /** Completed once every milestone and every delivery is accepted. */
    private function refreshCompletion(Contract $contract): void
    {
        $locked = Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();
        $milestonesOpen = ContractMilestone::query()->where('contract_id', $locked->id)->where('status', '!=', 'accepted')->exists();
        $deliveriesOpen = ContractDelivery::query()->where('contract_id', $locked->id)->whereNotIn('status', ['accepted', 'rejected'])->exists();
        $anyAccepted = ContractDelivery::query()->where('contract_id', $locked->id)->where('status', 'accepted')->exists();
        $status = ! $milestonesOpen && ! $deliveriesOpen && $anyAccepted ? 'completed' : 'implementing';

        if ($locked->status !== $status && in_array($locked->status, ['implementing', 'completed'], true)) {
            $locked->status = $status;
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();
        }
    }

    /**
     * docs/10 §15: inspection officers act on assigned contracts only. An active
     * "inspector" assignment on the activity stands in for office scope for the
     * delivery, inspection and acceptance steps; the permission is still checked.
     */
    private function authorize(User $actor, string $permission, Contract $contract): void
    {
        $activity = ProcurementActivity::query()->findOrFail($contract->procurement_activity_id);

        if (in_array($permission, self::INSPECTOR_PERMISSIONS, true)) {
            $this->bac->authorizeOnActivity($actor, $permission, $activity, 'contract', ['inspector']);

            return;
        }

        $this->authorization->authorize($actor, $permission, (int) $activity->office_id, 'contract');
    }

    /** @param  list<string>  $statuses */
    private function assertStatus(Contract $contract, array $statuses): void
    {
        $current = Contract::query()->whereKey($contract->id)->value('status');

        if (! in_array($current, $statuses, true)) {
            throw new BusinessValidationException('CONTRACT_STATE_INVALID', 'This cannot be done while the contract is '.str_replace('_', ' ', (string) $current).'.', ['contract' => ['Not allowed at this stage.']]);
        }
    }

    /**
     * @param  array<string, mixed>|null  $old
     * @param  array<string, mixed>|null  $new
     */
    private function audit(User $actor, string $action, Contract $contract, ?array $old, ?array $new, ?string $reason, ?string $requestId): void
    {
        $this->records->audit($actor, $action, 'contract', $contract->id, (int) ProcurementActivity::query()->whereKey($contract->procurement_activity_id)->value('office_id'), $old, $new, $reason, $requestId);
    }
}

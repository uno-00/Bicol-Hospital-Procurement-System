<?php

declare(strict_types=1);

namespace App\Application\Contract;

use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningContentHasher;
use App\Application\Planning\PlanningPolicyReader;
use App\Application\Policy\NumberGenerator;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Procurement\ProcurementRecords;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Domain\Workflow\TransitionCommand;
use App\Models\Award;
use App\Models\Contract;
use App\Models\ContractSignature;
use App\Models\ProcurementActivity;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

/**
 * FR-CON-001 to FR-CON-003. A contract is created from an award with a
 * Notice of Award. Legal review is recorded, then the signature ladder is
 * signed in the configured order; the ladder is policy
 * `contract.signature_ladder` because the authority matrix and e-signature
 * approach are open items 11 and 15. Signing the last step locks the contract
 * (hash and database trigger) and moves the activity to `contracted`.
 * Performance security is recorded and validated before the Notice to Proceed.
 */
final class ContractService
{
    public const LADDER_POLICY = 'contract.signature_ladder';

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementActivityService $activities,
        private readonly PlanningPolicyReader $policies,
        private readonly PlanningContentHasher $hasher,
        private readonly NumberGenerator $numbers,
        private readonly ProcurementRecords $records,
        private readonly Clock $clock,
    ) {}

    /** @param  array{title?: string, terms?: string, delivery_period?: string}  $details */
    public function create(ProcurementActivity $activity, array $details, User $actor, ?string $requestId): Contract
    {
        $this->authorization->authorize($actor, 'contract.record.create', $activity->office_id, 'contract');
        $this->activities->assertState($activity, ['noa_issued']);
        $award = Award::query()->where('procurement_activity_id', $activity->id)->where('status', 'noa_issued')->firstOrFail();
        $ladder = $this->ladder();

        return DB::transaction(function () use ($activity, $award, $details, $actor, $requestId, $ladder): Contract {
            if (Contract::query()->where('procurement_activity_id', $activity->id)->lockForUpdate()->exists()) {
                throw new BusinessValidationException('CONTRACT_EXISTS', 'This activity already has a contract.', ['contract' => ['Open the existing contract.']]);
            }

            $contract = Contract::query()->create([
                'id' => Ulid::generate()->toString(),
                'business_number' => $this->numbers->next('contract.record', ['fiscal_year' => (string) $activity->fiscal_year]),
                'procurement_activity_id' => $activity->id, 'award_id' => $award->id, 'supplier_id' => $award->supplier_id,
                'title' => $details['title'] ?? $activity->title, 'amount' => $award->amount, 'terms' => $details['terms'] ?? null,
                'delivery_period' => $details['delivery_period'] ?? $activity->delivery_period, 'status' => 'draft',
                'signature_ladder' => $ladder['steps'], 'legal_policy_version_id' => $ladder['policy_id'], 'created_by' => $actor->id, 'record_version' => 1,
            ]);
            $this->records->audit($actor, 'contract.created', 'contract', $contract->id, $activity->office_id, null, ['business_number' => $contract->business_number, 'award_id' => $award->id, 'amount' => (string) $contract->amount, 'ladder' => $ladder['steps']], null, $requestId);

            return $contract;
        });
    }

    /** @param  array{terms?: string, delivery_period?: string, title?: string}  $changes */
    public function update(Contract $contract, array $changes, User $actor, ?string $ifMatch, ?string $requestId): Contract
    {
        $this->authorization->authorize($actor, 'contract.version.manage', $this->officeOf($contract), 'contract');

        if ($contract->status !== 'draft') {
            throw new BusinessValidationException('CONTRACT_NOT_EDITABLE', 'Only a draft contract can be changed.', ['contract' => ['It is '.$contract->status.'.']]);
        }

        return DB::transaction(function () use ($contract, $changes, $actor, $ifMatch, $requestId): Contract {
            $locked = Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();
            $changes = array_intersect_key($changes, array_flip(['terms', 'delivery_period', 'title']));
            $old = $locked->only(array_keys($changes));
            $this->records->bump($locked, $ifMatch);
            $locked->fill($changes)->save();
            $this->records->audit($actor, 'contract.updated', 'contract', $locked->id, $this->officeOf($locked), $old, $changes, null, $requestId);

            return $locked;
        });
    }

    public function recordLegalReview(Contract $contract, string $remarks, User $actor, ?string $requestId): Contract
    {
        $this->authorization->authorize($actor, 'contract.review.legal', $this->officeOf($contract), 'contract');

        if ($contract->status !== 'draft') {
            throw new BusinessValidationException('CONTRACT_NOT_IN_DRAFT', 'Legal review is recorded on the draft.', ['contract' => ['It is '.$contract->status.'.']]);
        }

        return DB::transaction(function () use ($contract, $remarks, $actor, $requestId): Contract {
            $locked = Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();
            $locked->fill(['legal_review_remarks' => $remarks, 'legal_reviewed_by' => $actor->id, 'legal_reviewed_at' => $this->clock->now(), 'status' => 'for_signature', 'record_version' => (int) $locked->record_version + 1])->save();
            $this->records->audit($actor, 'contract.legal_reviewed', 'contract', $locked->id, $this->officeOf($locked), ['status' => 'draft'], ['status' => 'for_signature'], $remarks, $requestId);

            return $locked;
        });
    }

    /** Records the next signature of the ladder; the last one completes the contract. */
    public function sign(Contract $contract, string $signatoryRole, string $signatoryName, string $evidence, User $actor, ?string $requestId, WorkflowTransitionPipeline $pipeline): Contract
    {
        $this->authorization->authorize($actor, 'contract.sign', $this->officeOf($contract), 'contract');

        return DB::transaction(function () use ($contract, $signatoryRole, $signatoryName, $evidence, $actor, $requestId, $pipeline): Contract {
            $locked = Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== 'for_signature') {
                throw new BusinessValidationException('CONTRACT_NOT_FOR_SIGNATURE', 'The contract is not ready for signature.', ['contract' => ['It is '.$locked->status.'; record the legal review first.']]);
            }

            $signed = ContractSignature::query()->where('contract_id', $locked->id)->count();
            $ladder = $locked->signature_ladder;
            $expected = $ladder[$signed] ?? null;

            if ($expected !== $signatoryRole) {
                throw new BusinessValidationException('SIGNATURE_OUT_OF_ORDER', 'Signatures follow the configured order.', ['signatory_role' => ['Next to sign: '.($expected ?? 'nobody').'.']]);
            }

            ContractSignature::query()->create([
                'contract_id' => $locked->id, 'step' => $signed + 1, 'signatory_role' => $signatoryRole, 'signatory_name' => $signatoryName,
                'recorded_by' => $actor->id, 'signed_at' => $this->clock->now(), 'evidence_reference' => $evidence,
            ]);
            $this->records->audit($actor, 'contract.signed_step', 'contract', $locked->id, $this->officeOf($locked), null, ['step' => $signed + 1, 'signatory_role' => $signatoryRole, 'signatory_name' => $signatoryName], null, $requestId);

            if ($signed + 1 === count($ladder)) {
                $locked->status = 'signed';
                $locked->content_hash = $this->hasher->hash($this->content($locked));
                $locked->record_version = (int) $locked->record_version + 1;
                $locked->save();

                $activity = ProcurementActivity::query()->with('workflowInstance')->findOrFail($locked->procurement_activity_id);
                $pipeline->execute($activity->workflowInstance, new TransitionCommand(
                    transitionCode: 'contract_signed', actor: $actor, requestId: $requestId, ifMatchHeader: '"'.$activity->workflowInstance->record_version.'"',
                ));
            }

            return $locked->refresh();
        });
    }

    public function recordSecurity(Contract $contract, string $form, string $amount, string $reference, User $actor, ?string $requestId): Contract
    {
        $this->authorization->authorize($actor, 'contract.performance_security.manage', $this->officeOf($contract), 'contract');

        if (in_array($contract->status, ['ntp_issued'], true)) {
            throw new BusinessValidationException('CONTRACT_SECURITY_LOCKED', 'The Notice to Proceed is issued.', ['contract' => ['Too late to change the security.']]);
        }

        return DB::transaction(function () use ($contract, $form, $amount, $reference, $actor, $requestId): Contract {
            $locked = Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();
            $old = $locked->only(['security_form', 'security_amount', 'security_reference']);
            $locked->fill(['security_form' => $form, 'security_amount' => $amount, 'security_reference' => $reference, 'security_received_at' => $this->clock->now(), 'security_validated_by' => null, 'security_validated_at' => null, 'record_version' => (int) $locked->record_version + 1])->save();
            $this->records->audit($actor, 'contract.security.recorded', 'contract', $locked->id, $this->officeOf($locked), $old, ['security_form' => $form, 'security_amount' => $amount, 'security_reference' => $reference], null, $requestId);

            return $locked;
        });
    }

    /** The validator confirms the security matches the instrument; the required amount is not computed (open item 12). */
    public function validateSecurity(Contract $contract, User $actor, ?string $requestId): Contract
    {
        $this->authorization->authorize($actor, 'contract.performance_security.manage', $this->officeOf($contract), 'contract');

        if ($contract->security_received_at === null) {
            throw new BusinessValidationException('CONTRACT_SECURITY_MISSING', 'Record the performance security first.', ['security' => ['Not recorded.']]);
        }

        return DB::transaction(function () use ($contract, $actor, $requestId): Contract {
            $locked = Contract::query()->whereKey($contract->id)->lockForUpdate()->firstOrFail();
            $locked->fill(['security_validated_by' => $actor->id, 'security_validated_at' => $this->clock->now(), 'record_version' => (int) $locked->record_version + 1])->save();
            $this->records->audit($actor, 'contract.security.validated', 'contract', $locked->id, $this->officeOf($locked), null, ['security_reference' => $locked->security_reference], null, $requestId);

            return $locked;
        });
    }

    /** Runs inside the issue_ntp transition. */
    public function issueNtp(ProcurementActivity $activity, User $actor): void
    {
        $contract = Contract::query()->where('procurement_activity_id', $activity->id)->lockForUpdate()->firstOrFail();
        $contract->fill([
            'status' => 'ntp_issued', 'ntp_number' => $this->numbers->next('contract.ntp', ['fiscal_year' => (string) $activity->fiscal_year]),
            'ntp_issued_by' => $actor->id, 'ntp_issued_at' => $this->clock->now(), 'ntp_effective_on' => $this->clock->now()->format('Y-m-d'),
            'record_version' => (int) $contract->record_version + 1,
        ])->save();
    }

    /** @return list<string> */
    public function signatureProblems(ProcurementActivity $activity): array
    {
        $contract = Contract::query()->where('procurement_activity_id', $activity->id)->first();

        if ($contract === null) {
            return ['No contract is recorded.'];
        }

        $signed = ContractSignature::query()->where('contract_id', $contract->id)->count();

        return $contract->content_hash !== null && $signed === count($contract->signature_ladder ?? [])
            ? []
            : [sprintf('%d of %d signatures recorded.', $signed, count($contract->signature_ladder ?? []))];
    }

    /** @return list<string> */
    public function securityProblems(ProcurementActivity $activity): array
    {
        $contract = Contract::query()->where('procurement_activity_id', $activity->id)->first();

        return $contract === null || $contract->security_validated_at === null ? ['The performance security is not recorded and validated.'] : [];
    }

    public function find(string $id): Contract
    {
        return Contract::query()->findOrFail($id);
    }

    /** @return array{steps: list<string>, policy_id: string} */
    private function ladder(): array
    {
        $policy = $this->policies->activeVersion(self::LADDER_POLICY);
        $steps = $policy === null ? null : ($this->policies->rules($policy)['steps'] ?? null);

        if (is_string($steps)) {
            $steps = json_decode($steps, true) ?? array_map('trim', explode(',', $steps));
        }

        if (! is_array($steps) || $steps === []) {
            throw new BusinessValidationException('CONTRACT_LADDER_NOT_CONFIGURED', 'The contract signature sequence is not configured yet (decision register, open items 11 and 15).', ['contract' => ['Ask for the approval and signature matrix to be configured.']]);
        }

        return ['steps' => array_values(array_map('strval', $steps)), 'policy_id' => $policy->id];
    }

    /** @return array<string, mixed> */
    private function content(Contract $contract): array
    {
        return [
            'contract' => $contract->business_number, 'award_id' => $contract->award_id, 'supplier_id' => $contract->supplier_id, 'amount' => (string) $contract->amount,
            'terms' => $contract->terms, 'delivery_period' => $contract->delivery_period,
            'signatures' => ContractSignature::query()->where('contract_id', $contract->id)->orderBy('step')->get(['step', 'signatory_role', 'signatory_name', 'signed_at'])->toArray(),
        ];
    }

    private function officeOf(Contract $contract): int
    {
        return (int) ProcurementActivity::query()->whereKey($contract->procurement_activity_id)->value('office_id');
    }
}

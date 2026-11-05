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
        $requirement = $this->securityRequirement($contract, $form);

        if ($requirement !== null && bccomp(ProcurementRecords::money($amount), $requirement['required'], 2) < 0) {
            throw new BusinessValidationException('SECURITY_BELOW_MINIMUM', sprintf(
                'A %s must be at least %s%% of the contract price for %s: %s (IRR Sec. 68.4).',
                $requirement['label'], $requirement['rate'], $requirement['kind'] === 'consulting' ? 'Consulting Services' : ucfirst($requirement['kind']), number_format((float) $requirement['required'], 2),
            ), ['amount' => ['At least '.number_format((float) $requirement['required'], 2).'.']]);
        }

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

    /**
     * The minimum under IRR Sec. 68.4 for the form named: the percentage of the total contract price set
     * by the form and the kind of procurement. Null while the rule is not loaded. A form outside Sec. 68.4
     * is refused; a Performance Securing Declaration (Sec. 68.2) has no amount.
     *
     * @return array{kind: string, form: string, label: string, rate: string, required: string}|null
     */
    public function securityRequirement(Contract $contract, string $form): ?array
    {
        $policy = $this->policies->activeVersion('contract.performance_security');

        if ($policy === null) {
            return null;
        }

        $key = match (true) {
            (bool) preg_match('/securing declaration|\bpsd\b/i', $form) => 'declaration',
            (bool) preg_match('/surety/i', $form) => 'surety',
            (bool) preg_match('/bank draft|guarantee|letter of credit|\blc\b/i', $form) => 'bank',
            (bool) preg_match('/cash|cashier|manager/i', $form) => 'cash',
            default => throw new BusinessValidationException('SECURITY_FORM_UNKNOWN', 'Use a form of IRR Sec. 68.4: cash or a cashier\'s or manager\'s check; a bank draft, bank guarantee or irrevocable letter of credit; or a callable surety bond. A Performance Securing Declaration (Sec. 68.2) is also accepted where allowed.', ['form' => ['Name the form of the security.']]),
        };
        // BRHMC's choice of forms (IRR Sec. 68.4 lets the Procuring Entity choose), when set.
        $accepted = $this->policies->activeVersion('contract.performance_security_forms');
        $forms = $accepted === null ? null : (array) ($this->policies->rules($accepted)['forms'] ?? []);

        if ($forms !== null && ! in_array($key, $forms, true)) {
            throw new BusinessValidationException('SECURITY_FORM_NOT_ACCEPTED', 'BRHMC does not accept this form of performance security. Accepted: '.implode(', ', $forms).'.', ['form' => $forms]);
        }

        $kind = ProcurementRecords::kindOf(ProcurementActivity::query()->whereKey($contract->procurement_activity_id)->value('category'));
        $labels = ['cash' => 'cash or cashier\'s or manager\'s check', 'bank' => 'bank draft, guarantee or letter of credit', 'surety' => 'surety bond', 'declaration' => 'Performance Securing Declaration'];

        if ($key === 'declaration') {
            return ['kind' => $kind, 'form' => $key, 'label' => $labels[$key], 'rate' => '0', 'required' => '0.00'];
        }

        $rate = (string) (($this->policies->rules($policy)['rates'] ?? [])[$key][$kind] ?? '0');
        // Rounded up to the centavo, so the minimum is never understated.
        $exact = bcdiv(bcmul(ProcurementRecords::money($contract->amount), $rate, 4), '100', 4);
        $required = bcadd($exact, '0', 2);
        $required = bccomp($required, $exact, 4) < 0 ? bcadd($required, '0.01', 2) : $required;

        return ['kind' => $kind, 'form' => $key, 'label' => $labels[$key], 'rate' => $rate, 'required' => $required];
    }

    /** The validator confirms the security matches the instrument; the minimum amount is checked when it is recorded (Sec. 68.4). */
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

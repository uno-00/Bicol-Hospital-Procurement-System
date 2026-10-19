<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Policy\NumberGenerator;
use App\Application\Workflow\PermittedTransitionResolver;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\BudgetCallStatus;
use App\Domain\Planning\PlanningSectionType;
use App\Domain\Planning\ProposalStructureType;
use App\Models\BudgetCall;
use App\Models\ProjectProposal;
use App\Models\ProposalPlanningSection;
use App\Models\User;
use App\Models\WorkflowDefinition;
use App\Models\WorkflowInstance;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

final class ProjectProposalService
{
    public function __construct(
        private readonly NumberGenerator $numberGenerator,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly PermittedTransitionResolver $permittedTransitionResolver,
    ) {}

    /**
     * @param  array{
     *     budget_call_id: string,
     *     office_id?: int|null,
     *     structure_type: string,
     *     title: string,
     *     objective?: string|null,
     *     total_estimated_amount: string|float,
     *     requires_myca?: bool,
     *     target_implementation_year?: int|null,
     *     items?: list<array{title: string, description?: string|null, estimated_amount: string|float}>,
     *     year_amounts?: list<array{fiscal_year: int, amount: string|float}>,
     *     sections?: array<string, array<string, mixed>|null>
     * }  $payload
     *
     * @return array{proposal: ProjectProposal, instance: WorkflowInstance, permitted_actions: list<array<string, mixed>>}
     */
    public function create(array $payload, User $actor, ?string $requestId): array
    {
        return DB::transaction(function () use ($payload, $actor, $requestId): array {
            $budgetCall = BudgetCall::query()->lockForUpdate()->findOrFail($payload['budget_call_id']);

            if ($budgetCall->status !== BudgetCallStatus::Open->value) {
                throw new BusinessValidationException(
                    'BUDGET_CALL_NOT_OPEN',
                    'Project proposals can only be created while the Budget Call is open.',
                    ['budget_call_id' => ['Budget Call must be open.']],
                );
            }

            $structureType = ProposalStructureType::from($payload['structure_type']);
            $officeId = $payload['office_id'] ?? $actor->office_id;

            if ($officeId === null) {
                throw new BusinessValidationException(
                    'OFFICE_REQUIRED',
                    'An office is required for the project proposal.',
                    ['office_id' => ['Office is required.']],
                );
            }

            $items = $payload['items'] ?? [];

            if ($structureType === ProposalStructureType::MultiItem && $items === []) {
                throw new BusinessValidationException(
                    'PROPOSAL_ITEMS_REQUIRED',
                    'Multi-item proposals must include at least one line item.',
                    ['items' => ['Provide at least one item.']],
                );
            }

            $definition = WorkflowDefinition::query()
                ->where('code', 'planning.proposal')
                ->where('status', 'active')
                ->orderByDesc('version')
                ->firstOrFail();

            $schema = $definition->schema();
            $proposalId = Ulid::generate();
            $instanceId = Ulid::generate();

            $businessNumber = $this->numberGenerator->next('planning.proposal', [
                'fiscal_year' => (string) $budgetCall->fiscal_year,
            ]);

            $instance = WorkflowInstance::query()->create([
                'id' => $instanceId->toString(),
                'workflow_definition_id' => $definition->id,
                'definition_version' => $definition->version,
                'entity_type' => 'project_proposal',
                'entity_id' => $proposalId->toString(),
                'current_state' => $schema->initialState,
                'office_id' => $officeId,
                'record_version' => 1,
            ]);

            $proposal = ProjectProposal::query()->create([
                'id' => $proposalId->toString(),
                'budget_call_id' => $budgetCall->id,
                'workflow_instance_id' => $instance->id,
                'office_id' => $officeId,
                'business_number' => $businessNumber,
                'structure_type' => $structureType->value,
                'title' => $payload['title'],
                'objective' => $payload['objective'] ?? null,
                'total_estimated_amount' => $payload['total_estimated_amount'],
                'requires_myca' => (bool) ($payload['requires_myca'] ?? false),
                'target_implementation_year' => $payload['target_implementation_year'] ?? null,
                'details' => $payload['details'] ?? null,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            foreach ($items as $index => $item) {
                $proposal->items()->create($this->itemAttributes($index, $item));
            }

            foreach ($payload['year_amounts'] ?? [] as $yearAmount) {
                $proposal->yearAmounts()->create([
                    'fiscal_year' => $yearAmount['fiscal_year'],
                    'amount' => $yearAmount['amount'],
                ]);
            }

            $sectionContent = $payload['sections'] ?? [];

            foreach (PlanningSectionType::cases() as $sectionType) {
                ProposalPlanningSection::query()->create([
                    'project_proposal_id' => $proposal->id,
                    'section_type' => $sectionType->value,
                    'content' => $sectionContent[$sectionType->value] ?? null,
                    'status' => 'draft',
                ]);
            }

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.proposal.created',
                entityType: 'project_proposal',
                entityId: $proposal->id,
                officeId: $officeId,
                newData: [
                    'business_number' => $businessNumber,
                    'budget_call_id' => $budgetCall->id,
                    'structure_type' => $structureType->value,
                    'title' => $proposal->title,
                ],
                requestId: $requestId,
            ));

            $proposal->load(['items', 'yearAmounts', 'planningSections', 'budgetCall']);

            return [
                'proposal' => $proposal,
                'instance' => $instance,
                'permitted_actions' => $this->permittedTransitionResolver->resolve(
                    $instance,
                    $actor,
                    $definition->schema(),
                ),
            ];
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     *
     * @return array{proposal: ProjectProposal, instance: WorkflowInstance, permitted_actions: list<array<string, mixed>>}
     */
    public function update(
        ProjectProposal $proposal,
        array $payload,
        User $actor,
        ?string $requestId,
        ?string $ifMatchHeader,
    ): array {
        return DB::transaction(function () use ($proposal, $payload, $actor, $requestId, $ifMatchHeader): array {
            $locked = ProjectProposal::query()
                ->with(['workflowInstance.definition', 'items', 'yearAmounts', 'planningSections', 'budgetCall'])
                ->whereKey($proposal->id)
                ->lockForUpdate()
                ->firstOrFail();

            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatchHeader);

            $instance = $locked->workflowInstance;
            $editableStates = ['draft', 'returned'];

            if (! in_array($instance->current_state, $editableStates, true)) {
                throw new BusinessValidationException(
                    'PROPOSAL_NOT_EDITABLE',
                    'Only draft or returned proposals can be edited.',
                    ['workflow' => ['Proposal is not in an editable state.']],
                );
            }

            $locked->fill(array_filter([
                'title' => $payload['title'] ?? null,
                'objective' => array_key_exists('objective', $payload) ? $payload['objective'] : null,
                'total_estimated_amount' => $payload['total_estimated_amount'] ?? null,
                'requires_myca' => $payload['requires_myca'] ?? null,
                'target_implementation_year' => $payload['target_implementation_year'] ?? null,
                'details' => $payload['details'] ?? null,
            ], static fn ($value): bool => $value !== null));

            if (isset($payload['structure_type'])) {
                $locked->structure_type = ProposalStructureType::from($payload['structure_type'])->value;
            }

            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            if (isset($payload['items'])) {
                $locked->items()->delete();

                foreach ($payload['items'] as $index => $item) {
                    $locked->items()->create($this->itemAttributes($index, $item));
                }
            }

            if (isset($payload['year_amounts'])) {
                $locked->yearAmounts()->delete();

                foreach ($payload['year_amounts'] as $yearAmount) {
                    $locked->yearAmounts()->create([
                        'fiscal_year' => $yearAmount['fiscal_year'],
                        'amount' => $yearAmount['amount'],
                    ]);
                }
            }

            if (isset($payload['sections']) && is_array($payload['sections'])) {
                foreach ($payload['sections'] as $sectionType => $content) {
                    ProposalPlanningSection::query()
                        ->where('project_proposal_id', $locked->id)
                        ->where('section_type', $sectionType)
                        ->update(['content' => $content]);
                }
            }

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.proposal.updated',
                entityType: 'project_proposal',
                entityId: $locked->id,
                officeId: $locked->office_id,
                newData: ['title' => $locked->title],
                requestId: $requestId,
            ));

            $locked->load(['items', 'yearAmounts', 'planningSections', 'budgetCall']);

            return [
                'proposal' => $locked,
                'instance' => $instance->refresh(),
                'permitted_actions' => $this->permittedTransitionResolver->resolve(
                    $instance,
                    $actor,
                    $instance->definition->schema(),
                ),
            ];
        });
    }

    /**
     * @param  array<string, mixed>  $item
     *
     * @return array<string, mixed>
     */
    private function itemAttributes(int $index, array $item): array
    {
        return [
            'line_number' => $index + 1,
            'title' => $item['title'],
            'description' => $item['description'] ?? null,
            'estimated_amount' => $item['estimated_amount'],
            'unit' => $item['unit'] ?? null,
            'quantity' => $item['quantity'] ?? null,
            'unit_cost' => $item['unit_cost'] ?? null,
            'expense_class' => $item['expense_class'] ?? null,
        ];
    }

    public function find(string $proposalId): ProjectProposal
    {
        return ProjectProposal::query()
            ->with([
                'workflowInstance.definition',
                'items',
                'yearAmounts',
                'planningSections.documentArtifact.latestVersion',
                'budgetCall',
                'snapshots',
            ])
            ->findOrFail($proposalId);
    }
}

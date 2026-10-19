<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Policy\NumberGenerator;
use App\Application\Workflow\PermittedTransitionResolver;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\AppType;
use App\Domain\Planning\PlanLineBuilder;
use App\Domain\Planning\RankingRoundStatus;
use App\Domain\Planning\SelectionDecisionType;
use App\Models\AppItem;
use App\Models\AppRevision;
use App\Models\AppVersion;
use App\Models\BudgetCall;
use App\Models\IndicativePpmpItem;
use App\Models\Office;
use App\Models\ProjectRanking;
use App\Models\RankingEntry;
use App\Models\User;
use App\Models\WorkflowDefinition;
use App\Models\WorkflowInstance;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Ulid;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * FR-PLN-013 / FR-PLN-014. The agency-wide Indicative APP is generated only
 * from projects the HoPE selected, line by line from the agency Indicative
 * PPMP. Its items are never edited. Review, approval and lock run through
 * the `planning.indicative_app` workflow. A locked APP is changed only by a
 * revision: a new version that supersedes it, with a recorded reason.
 */
final class IndicativeAppService
{
    public const WORKFLOW_CODE = 'planning.indicative_app';

    public const NUMBERING_CODE = 'planning.indicative_app';

    public const ENTITY_TYPE = 'app_version';

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly NumberGenerator $numberGenerator,
        private readonly HopeSelectionService $selections,
        private readonly PermittedTransitionResolver $permittedTransitionResolver,
        private readonly PlanningContentHasher $hasher,
        private readonly ProposalPlanData $planData,
    ) {}

    public function generate(string $budgetCallId, User $actor, ?string $requestId): AppVersion
    {
        $agencyOfficeId = $this->agencyOfficeId();
        $this->authorization->authorize($actor, 'planning.app.generate', $agencyOfficeId, 'planning');

        return DB::transaction(function () use ($budgetCallId, $actor, $requestId, $agencyOfficeId): AppVersion {
            $budgetCall = BudgetCall::query()->lockForUpdate()->findOrFail($budgetCallId);

            if (AppVersion::query()
                ->where('budget_call_id', $budgetCall->id)
                ->where('app_type', AppType::Indicative->value)
                ->exists()) {
                throw new BusinessValidationException(
                    'APP_EXISTS',
                    'An Indicative APP already exists for this Budget Call. Changes to a locked APP go through a controlled revision.',
                    ['app' => ['Use the existing Indicative APP, or revise it once it is locked.']],
                );
            }

            $version = $this->buildVersion($budgetCall, 1, null, $actor, $agencyOfficeId);

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.app.generated',
                entityType: self::ENTITY_TYPE,
                entityId: $version->id,
                officeId: $agencyOfficeId,
                newData: $this->auditSummary($version),
                requestId: $requestId,
            ));

            return $this->find($version->id);
        });
    }

    public function revise(AppVersion $source, string $reason, User $actor, ?string $requestId): AppVersion
    {
        $agencyOfficeId = $this->agencyOfficeId();
        $this->authorization->authorize($actor, 'planning.app.generate', $agencyOfficeId, 'planning');

        $reason = trim($reason);

        if ($reason === '') {
            throw new BusinessValidationException(
                'APP_REVISION_REASON_REQUIRED',
                'A reason is required to revise a locked Indicative APP.',
                ['reason' => ['Give the reason for the revision.']],
            );
        }

        return DB::transaction(function () use ($source, $reason, $actor, $requestId, $agencyOfficeId): AppVersion {
            $budgetCall = BudgetCall::query()->lockForUpdate()->findOrFail($source->budget_call_id);
            $locked = AppVersion::query()->with('workflowInstance')->whereKey($source->id)->lockForUpdate()->firstOrFail();

            if ($locked->workflowInstance->current_state !== 'locked') {
                throw new BusinessValidationException(
                    'APP_NOT_REVISABLE',
                    'Only a locked Indicative APP can be revised.',
                    ['app' => ['Lock this version before revising it.']],
                );
            }

            if (AppVersion::query()->where('supersedes_app_version_id', $locked->id)->exists()) {
                throw new BusinessValidationException(
                    'APP_ALREADY_SUPERSEDED',
                    'This Indicative APP version has already been superseded by a revision.',
                    ['app' => ['Revise the latest version instead.']],
                );
            }

            $version = $this->buildVersion(
                $budgetCall,
                (int) $locked->version_number + 1,
                $locked,
                $actor,
                $agencyOfficeId,
            );

            AppRevision::query()->create([
                'id' => Ulid::generate()->toString(),
                'app_version_id' => $version->id,
                'supersedes_app_version_id' => $locked->id,
                'reason' => $reason,
                'created_by' => $actor->id,
            ]);

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.app.revision_created',
                entityType: self::ENTITY_TYPE,
                entityId: $version->id,
                officeId: $agencyOfficeId,
                oldData: [
                    'app_version_id' => $locked->id,
                    'version_number' => $locked->version_number,
                    'content_hash' => $locked->content_hash,
                ],
                newData: $this->auditSummary($version),
                reason: $reason,
                requestId: $requestId,
            ));

            return $this->find($version->id);
        });
    }

    public function find(string $appVersionId): AppVersion
    {
        return AppVersion::query()
            ->with(['items.projectProposal', 'items.office', 'workflowInstance.definition', 'revision', 'supersededBy', 'dbmPackage'])
            ->findOrFail($appVersionId);
    }

    /** @return Collection<int, AppVersion> */
    public function listForBudgetCall(string $budgetCallId): Collection
    {
        return AppVersion::query()
            ->with(['workflowInstance', 'supersededBy'])
            ->where('budget_call_id', $budgetCallId)
            ->where('app_type', AppType::Indicative->value)
            ->orderBy('version_number')
            ->get();
    }

    /** @return list<array<string, mixed>> */
    public function permittedActions(AppVersion $version, User $actor): array
    {
        $instance = $version->workflowInstance()->with('definition')->firstOrFail();

        return $this->permittedTransitionResolver->resolve($instance, $actor, $instance->definition->schema());
    }

    /**
     * Canonical content of an APP version: what the lock hash covers.
     *
     * @return array<string, mixed>
     */
    public function canonicalContent(AppVersion $version): array
    {
        $items = AppItem::query()->where('app_version_id', $version->id)->orderBy('line_number')->get();

        return [
            'app_version_id' => $version->id,
            'business_number' => $version->business_number,
            'budget_call_id' => $version->budget_call_id,
            'fiscal_year' => $version->fiscal_year,
            'app_type' => $version->app_type,
            'version_number' => $version->version_number,
            'supersedes_app_version_id' => $version->supersedes_app_version_id,
            'total_amount' => (string) $version->total_amount,
            'currency' => $version->currency,
            'items' => $items->map(static fn (AppItem $item): array => [
                'line_number' => $item->line_number,
                'indicative_ppmp_item_id' => $item->indicative_ppmp_item_id,
                'project_proposal_id' => $item->project_proposal_id,
                'selection_decision_id' => $item->selection_decision_id,
                'project_rank' => $item->project_rank,
                'office_id' => $item->office_id,
                'description' => $item->description,
                'amount' => (string) $item->amount,
                'abc' => $item->abc === null ? null : (string) $item->abc,
                'category' => $item->category,
                'expense_class' => $item->expense_class,
                'fund_source' => $item->fund_source,
                'schedule' => $item->schedule,
                'requires_myca' => (bool) $item->requires_myca,
                'mode_code' => $item->mode_code,
                'currency' => $item->currency,
            ])->all(),
        ];
    }

    public function contentHash(AppVersion $version): string
    {
        return $this->hasher->hash($this->canonicalContent($version));
    }

    private function buildVersion(
        BudgetCall $budgetCall,
        int $versionNumber,
        ?AppVersion $supersedes,
        User $actor,
        int $agencyOfficeId,
    ): AppVersion {
        $ranking = ProjectRanking::query()->where('budget_call_id', $budgetCall->id)->first();

        if ($ranking === null || $ranking->status !== RankingRoundStatus::Completed->value) {
            throw new BusinessValidationException(
                'RANKING_NOT_COMPLETED',
                'The Indicative APP is generated from a completed ranking and HoPE selection.',
                ['ranking' => ['Complete the ranking round first.']],
            );
        }

        $entries = RankingEntry::query()->where('project_ranking_id', $ranking->id)->get()->keyBy('project_proposal_id');
        $decisions = $this->selections->currentDecisions($ranking);

        $undecided = $entries->keys()->diff($decisions->keys())->values()->all();

        if ($undecided !== []) {
            throw new BusinessValidationException(
                'SELECTION_INCOMPLETE',
                'The HoPE has not recorded a decision for every ranked project.',
                ['selection' => array_map(static fn (string $id): string => "Project {$id} has no selection decision.", $undecided)],
            );
        }

        $selected = $decisions->filter(static fn ($decision): bool => $decision->decision === SelectionDecisionType::Selected->value);

        if ($selected->isEmpty()) {
            throw new BusinessValidationException(
                'APP_NO_SELECTED_PROJECTS',
                'No project was selected, so there is nothing to include in the Indicative APP.',
                ['selection' => ['At least one project must be selected.']],
            );
        }

        $ppmpItems = IndicativePpmpItem::query()
            ->with('projectProposal')
            ->where('indicative_ppmp_version_id', $ranking->source_ppmp_version_id)
            ->whereIn('project_proposal_id', $selected->keys()->all())
            ->get()
            ->sortBy([
                static fn (IndicativePpmpItem $a, IndicativePpmpItem $b): int => ($entries->get($a->project_proposal_id)->rank <=> $entries->get($b->project_proposal_id)->rank),
                ['line_number', 'asc'],
            ])
            ->values();

        $definition = WorkflowDefinition::query()
            ->where('code', self::WORKFLOW_CODE)
            ->where('status', 'active')
            ->orderByDesc('version')
            ->firstOrFail();

        $versionId = Ulid::generate()->toString();

        $instance = WorkflowInstance::query()->create([
            'id' => Ulid::generate()->toString(),
            'workflow_definition_id' => $definition->id,
            'definition_version' => $definition->version,
            'entity_type' => self::ENTITY_TYPE,
            'entity_id' => $versionId,
            'current_state' => $definition->schema()->initialState,
            'office_id' => $agencyOfficeId,
            'record_version' => 1,
        ]);

        $businessNumber = $this->numberGenerator->next(self::NUMBERING_CODE, [
            'fiscal_year' => (string) $budgetCall->fiscal_year,
        ]);

        $version = AppVersion::query()->create([
            'id' => $versionId,
            'budget_call_id' => $budgetCall->id,
            'fiscal_year' => $budgetCall->fiscal_year,
            'app_type' => AppType::Indicative->value,
            'version_number' => $versionNumber,
            'business_number' => $businessNumber,
            'workflow_instance_id' => $instance->id,
            'project_ranking_id' => $ranking->id,
            'source_ppmp_version_id' => $ranking->source_ppmp_version_id,
            'supersedes_app_version_id' => $supersedes?->id,
            'office_id' => $agencyOfficeId,
            'total_amount' => '0.00',
            'created_by' => $actor->id,
            'record_version' => 1,
        ]);

        $total = '0.00';

        // One APP line per selected project, in rank order. A project with
        // CO and MOOE lines in the PPMP keeps its first PPMP line as the link.
        $byProposal = $ppmpItems->groupBy('project_proposal_id');
        $lineNumber = 0;

        foreach ($byProposal as $proposalId => $proposalLines) {
            $first = $proposalLines->first();
            $data = $this->planData->of($first->projectProposal);
            $fyAmount = PlanLineBuilder::fyAmount($data);
            $lineNumber++;

            AppItem::query()->create([
                'id' => Ulid::generate()->toString(),
                'app_version_id' => $version->id,
                'line_number' => $lineNumber,
                'indicative_ppmp_item_id' => $first->id,
                'project_proposal_id' => $proposalId,
                'selection_decision_id' => $decisions->get($proposalId)->id,
                'project_rank' => $entries->get($proposalId)->rank,
                'office_id' => $first->projectProposal->office_id,
                'description' => mb_substr($first->projectProposal->title, 0, 255),
                'amount' => $fyAmount,
                'abc' => $data['estimated_amount'],
                'currency' => $first->currency,
                'category' => $data['category'],
                'expense_class' => $data['expense_class'],
                'fund_source' => trim($data['wfp_fund_source']) === '' ? PlanLineBuilder::defaultFundSource($data['expense_class']) : $data['wfp_fund_source'],
                'schedule' => PlanLineBuilder::scheduleFor((int) $budgetCall->fiscal_year, $data['target_quarter']),
                'requires_myca' => $data['requires_myca'],
                // The procurement mode is recommended by the BAC (IRR Sec 7.7.2(d)); it is not inferred here.
                'mode_code' => null,
                'mode_label' => null,
                'inclusion_status' => 'included',
            ]);

            $total = bcadd($total, $fyAmount, 2);
        }

        $version->total_amount = $total;
        $version->save();

        return $version;
    }

    /** @return array<string, mixed> */
    private function auditSummary(AppVersion $version): array
    {
        return [
            'business_number' => $version->business_number,
            'budget_call_id' => $version->budget_call_id,
            'version_number' => $version->version_number,
            'project_ranking_id' => $version->project_ranking_id,
            'source_ppmp_version_id' => $version->source_ppmp_version_id,
            'supersedes_app_version_id' => $version->supersedes_app_version_id,
            'item_count' => AppItem::query()->where('app_version_id', $version->id)->count(),
            'total_amount' => (string) $version->total_amount,
        ];
    }

    private function agencyOfficeId(): int
    {
        return (int) Office::query()->where('code', 'BRHMC')->firstOrFail()->id;
    }
}

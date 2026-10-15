<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Notification\NotificationDispatcher;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\IndicativePpmpStatus;
use App\Domain\Planning\PpmpScope;
use App\Domain\Planning\RankingMethodRules;
use App\Domain\Planning\RankingOrderValidator;
use App\Domain\Planning\RankingRoundStatus;
use App\Models\BudgetCall;
use App\Models\IndicativePpmpVersion;
use App\Models\Office;
use App\Models\PlanningBp202WfpPackage;
use App\Models\ProjectProposal;
use App\Models\ProjectRanking;
use App\Models\RankingEntry;
use App\Models\User;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

/**
 * FR-PLN-011. A ranking round lists every eligible project (approved and in
 * the consolidated agency Indicative PPMP). An authorized ranking user
 * records each project's rank; the round is then completed and its final
 * order is frozen with a hash. The scoring method itself is not decided
 * by the system — see RankingMethodRules.
 */
final class ProjectRankingService
{
    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly NotificationDispatcher $notifications,
        private readonly PlanningPolicyReader $policies,
        private readonly PlanningContentHasher $hasher,
        private readonly RankingOrderValidator $validator,
        private readonly Clock $clock,
    ) {}

    public function create(string $budgetCallId, User $actor, ?string $requestId): ProjectRanking
    {
        $agencyOfficeId = $this->agencyOfficeId();
        $this->authorization->authorize($actor, 'planning.ranking.create', $agencyOfficeId, 'planning');

        return DB::transaction(function () use ($budgetCallId, $actor, $requestId, $agencyOfficeId): ProjectRanking {
            $budgetCall = BudgetCall::query()->lockForUpdate()->findOrFail($budgetCallId);

            if (ProjectRanking::query()->where('budget_call_id', $budgetCall->id)->exists()) {
                throw new BusinessValidationException(
                    'RANKING_ROUND_EXISTS',
                    'A ranking round already exists for this Budget Call.',
                    ['budget_call_id' => ['Use the existing ranking round.']],
                );
            }

            $policyVersion = $this->policies->activeVersion(RankingMethodRules::POLICY_CODE);

            if ($policyVersion === null) {
                throw new BusinessValidationException(
                    'RANKING_METHOD_NOT_CONFIGURED',
                    'No ranking methodology is in force. BRHMC must confirm the ranking criteria, tie handling and HoPE override rule (decision register, open item 2) before projects can be ranked.',
                    ['policy' => ['Activate a version of the planning.ranking_method policy.']],
                );
            }

            $ppmp = IndicativePpmpVersion::query()
                ->with('items')
                ->where('budget_call_id', $budgetCall->id)
                ->where('scope', PpmpScope::Agency->value)
                ->where('status', IndicativePpmpStatus::Consolidated->value)
                ->first();

            if ($ppmp === null) {
                throw new BusinessValidationException(
                    'AGENCY_PPMP_NOT_READY',
                    'Consolidate the agency Indicative PPMP before ranking projects.',
                    ['ppmp' => ['A consolidated agency Indicative PPMP is required.']],
                );
            }

            if (! PlanningBp202WfpPackage::query()->where('budget_call_id', $budgetCall->id)->exists()) {
                throw new BusinessValidationException(
                    'BP202_WFP_NOT_READY',
                    'Generate the consolidated BP202 and WFP before ranking projects.',
                    ['bp202_wfp' => ['A BP202 / WFP package is required.']],
                );
            }

            $amountsByProposal = [];

            foreach ($ppmp->items as $item) {
                $amountsByProposal[$item->project_proposal_id] = bcadd(
                    $amountsByProposal[$item->project_proposal_id] ?? '0',
                    (string) $item->amount,
                    2,
                );
            }

            $proposals = ProjectProposal::query()
                ->whereIn('id', array_keys($amountsByProposal))
                ->whereHas('workflowInstance', fn ($query) => $query->where('current_state', 'approved'))
                ->orderBy('business_number')
                ->get();

            if ($proposals->isEmpty()) {
                throw new BusinessValidationException(
                    'RANKING_NO_ELIGIBLE_PROJECTS',
                    'No approved projects in the agency Indicative PPMP are available to rank.',
                    ['proposals' => ['Approve and consolidate project proposals first.']],
                );
            }

            $ranking = ProjectRanking::query()->create([
                'id' => Ulid::generate()->toString(),
                'budget_call_id' => $budgetCall->id,
                'source_ppmp_version_id' => $ppmp->id,
                'legal_policy_version_id' => $policyVersion->id,
                'status' => RankingRoundStatus::Draft->value,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            foreach ($proposals as $proposal) {
                RankingEntry::query()->create([
                    'id' => Ulid::generate()->toString(),
                    'project_ranking_id' => $ranking->id,
                    'project_proposal_id' => $proposal->id,
                    'office_id' => $proposal->office_id,
                    'total_amount' => $amountsByProposal[$proposal->id],
                ]);
            }

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.ranking.created',
                entityType: 'project_ranking',
                entityId: $ranking->id,
                officeId: $agencyOfficeId,
                newData: [
                    'budget_call_id' => $budgetCall->id,
                    'source_ppmp_version_id' => $ppmp->id,
                    'legal_policy_version_id' => $policyVersion->id,
                    'project_count' => $proposals->count(),
                ],
                requestId: $requestId,
            ));

            return $this->find($ranking->id);
        });
    }

    /**
     * @param  list<array{project_proposal_id: string, rank?: int|null, score?: string|float|null, remarks?: string|null}>  $entries
     */
    public function recordEntries(
        ProjectRanking $ranking,
        array $entries,
        User $actor,
        ?string $requestId,
        ?string $ifMatchHeader,
    ): ProjectRanking {
        $agencyOfficeId = $this->agencyOfficeId();
        $this->authorization->authorize($actor, 'planning.ranking.record', $agencyOfficeId, 'planning');

        return DB::transaction(function () use ($ranking, $entries, $actor, $requestId, $ifMatchHeader, $agencyOfficeId): ProjectRanking {
            $locked = ProjectRanking::query()->whereKey($ranking->id)->lockForUpdate()->firstOrFail();

            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatchHeader);
            $this->assertDraft($locked);

            $existing = RankingEntry::query()
                ->where('project_ranking_id', $locked->id)
                ->get()
                ->keyBy('project_proposal_id');

            $changes = [];
            $now = $this->clock->now();

            foreach ($entries as $input) {
                $entry = $existing->get($input['project_proposal_id']);

                if ($entry === null) {
                    throw new BusinessValidationException(
                        'RANKING_ENTRY_UNKNOWN',
                        'A project in the request is not part of this ranking round.',
                        ['entries' => ["Project {$input['project_proposal_id']} is not in this round."]],
                    );
                }

                $old = ['rank' => $entry->rank, 'score' => $entry->score, 'remarks' => $entry->remarks];

                $entry->rank = array_key_exists('rank', $input) ? ($input['rank'] === null ? null : (int) $input['rank']) : $entry->rank;
                $entry->score = array_key_exists('score', $input) ? $input['score'] : $entry->score;
                $entry->remarks = array_key_exists('remarks', $input) ? $input['remarks'] : $entry->remarks;
                $entry->recorded_by = $actor->id;
                $entry->recorded_at = $now;
                $entry->save();

                $changes[] = [
                    'project_proposal_id' => $entry->project_proposal_id,
                    'old' => $old,
                    'new' => ['rank' => $entry->rank, 'score' => $entry->score, 'remarks' => $entry->remarks],
                ];
            }

            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.ranking.entries_recorded',
                entityType: 'project_ranking',
                entityId: $locked->id,
                officeId: $agencyOfficeId,
                newData: ['changes' => $changes],
                requestId: $requestId,
            ));

            return $this->find($locked->id);
        });
    }

    public function complete(
        ProjectRanking $ranking,
        User $actor,
        ?string $requestId,
        ?string $ifMatchHeader,
    ): ProjectRanking {
        $agencyOfficeId = $this->agencyOfficeId();
        $this->authorization->authorize($actor, 'planning.ranking.complete', $agencyOfficeId, 'planning');

        $completed = DB::transaction(function () use ($ranking, $actor, $requestId, $ifMatchHeader, $agencyOfficeId): ProjectRanking {
            $locked = ProjectRanking::query()
                ->with(['entries.projectProposal', 'policyVersion'])
                ->whereKey($ranking->id)
                ->lockForUpdate()
                ->firstOrFail();

            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatchHeader);
            $this->assertDraft($locked);

            $rules = $this->policies->rankingRules($locked->policyVersion);

            $errors = $this->validator->validateForCompletion(
                $locked->entries->map(static fn (RankingEntry $entry): array => [
                    'proposal_id' => $entry->project_proposal_id,
                    'rank' => $entry->rank,
                    'score' => $entry->score === null ? null : (string) $entry->score,
                ])->all(),
                $rules,
            );

            if ($errors !== []) {
                throw new BusinessValidationException(
                    'RANKING_INCOMPLETE',
                    'The ranking cannot be completed yet.',
                    $errors,
                );
            }

            $finalOrder = $locked->entries
                ->sortBy([['rank', 'asc'], ['projectProposal.business_number', 'asc']])
                ->values()
                ->map(static fn (RankingEntry $entry): array => [
                    'rank' => $entry->rank,
                    'project_proposal_id' => $entry->project_proposal_id,
                    'business_number' => $entry->projectProposal?->business_number,
                    'score' => $entry->score === null ? null : (string) $entry->score,
                    'total_amount' => (string) $entry->total_amount,
                ])
                ->all();

            $locked->final_order = $finalOrder;
            $locked->final_order_hash = $this->hasher->hash($finalOrder);
            $locked->status = RankingRoundStatus::Completed->value;
            $locked->completed_by = $actor->id;
            $locked->completed_at = $this->clock->now();
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.ranking.completed',
                entityType: 'project_ranking',
                entityId: $locked->id,
                officeId: $agencyOfficeId,
                newData: [
                    'final_order' => $finalOrder,
                    'final_order_hash' => $locked->final_order_hash,
                    'ranking_rules' => $rules->toArray(),
                ],
                requestId: $requestId,
            ));

            return $locked;
        });

        $this->notifications->dispatchEvent(
            eventType: 'planning.ranking.completed',
            variables: [
                'entity_type' => 'project_ranking',
                'entity_id' => $completed->id,
                'actor_name' => $actor->name,
                'project_count' => (string) count($completed->final_order ?? []),
            ],
            entityType: 'project_ranking',
            entityId: $completed->id,
            officeId: $agencyOfficeId,
            actionPath: '/planning/rankings/'.$completed->id,
        );

        return $this->find($completed->id);
    }

    public function find(string $rankingId): ProjectRanking
    {
        return ProjectRanking::query()
            ->with(['entries.projectProposal', 'entries.office', 'policyVersion.policy'])
            ->findOrFail($rankingId);
    }

    public function findForBudgetCall(string $budgetCallId): ProjectRanking
    {
        $ranking = ProjectRanking::query()->where('budget_call_id', $budgetCallId)->firstOrFail();

        return $this->find($ranking->id);
    }

    public function rules(ProjectRanking $ranking): RankingMethodRules
    {
        return $this->policies->rankingRules($ranking->policyVersion()->firstOrFail());
    }

    private function assertDraft(ProjectRanking $ranking): void
    {
        if ($ranking->status !== RankingRoundStatus::Draft->value) {
            throw new BusinessValidationException(
                'RANKING_ALREADY_COMPLETED',
                'This ranking round is completed and can no longer be changed.',
                ['ranking' => ['Completed rankings are immutable.']],
            );
        }
    }

    private function agencyOfficeId(): int
    {
        return (int) Office::query()->where('code', 'BRHMC')->firstOrFail()->id;
    }
}

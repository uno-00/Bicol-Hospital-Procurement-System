<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\AppType;
use App\Domain\Planning\RankingRoundStatus;
use App\Domain\Planning\SelectionDecisionType;
use App\Domain\Planning\SelectionOrderEvaluator;
use App\Models\AppVersion;
use App\Models\Office;
use App\Models\ProjectRanking;
use App\Models\RankingEntry;
use App\Models\SelectionDecision;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * FR-PLN-012. The HoPE records a selected / not-selected decision for each
 * ranked project. Decisions are append-only: a change is a new row that
 * supersedes the old one, so both selected and non-selected history stay.
 */
final class HopeSelectionService
{
    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly ProjectRankingService $rankings,
        private readonly SelectionOrderEvaluator $orderEvaluator,
        private readonly Clock $clock,
    ) {}

    /**
     * @param  list<array{project_proposal_id: string, decision: string, reason?: string|null}>  $decisions
     *
     * @return Collection<string, SelectionDecision> current decisions keyed by proposal id
     */
    public function record(ProjectRanking $ranking, array $decisions, User $actor, ?string $requestId): Collection
    {
        $agencyOfficeId = $this->agencyOfficeId();
        $this->authorization->authorize($actor, 'planning.selection.record', $agencyOfficeId, 'planning');

        return DB::transaction(function () use ($ranking, $decisions, $actor, $requestId, $agencyOfficeId): Collection {
            $locked = ProjectRanking::query()->whereKey($ranking->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== RankingRoundStatus::Completed->value) {
                throw new BusinessValidationException(
                    'RANKING_NOT_COMPLETED',
                    'Projects can only be selected after the ranking round is completed.',
                    ['ranking' => ['Complete the ranking round first.']],
                );
            }

            if ($this->hasAppInProgress($locked->budget_call_id)) {
                throw new BusinessValidationException(
                    'SELECTION_LOCKED_BY_APP',
                    'An Indicative APP generated from this selection is still in progress. Selection can change again only after that APP is locked, through a controlled APP revision.',
                    ['selection' => ['Selection is frozen while an Indicative APP is in progress.']],
                );
            }

            $entries = RankingEntry::query()
                ->where('project_ranking_id', $locked->id)
                ->get()
                ->keyBy('project_proposal_id');

            $current = $this->currentDecisions($locked);
            $rules = $this->rankings->rules($locked);

            $merged = $current->map(static fn (SelectionDecision $decision): SelectionDecisionType => SelectionDecisionType::from($decision->decision))->all();
            $incoming = [];

            foreach ($decisions as $input) {
                $proposalId = $input['project_proposal_id'];

                if (! $entries->has($proposalId)) {
                    throw new BusinessValidationException(
                        'SELECTION_PROJECT_NOT_RANKED',
                        'A project in the request is not part of the completed ranking.',
                        ['decisions' => ["Project {$proposalId} was not ranked."]],
                    );
                }

                if (isset($incoming[$proposalId])) {
                    throw new BusinessValidationException(
                        'SELECTION_DUPLICATE_PROJECT',
                        'Each project may appear only once per request.',
                        ['decisions' => ["Project {$proposalId} appears more than once."]],
                    );
                }

                $type = SelectionDecisionType::from($input['decision']);
                $reason = isset($input['reason']) ? trim((string) $input['reason']) : null;
                $reason = $reason === '' ? null : $reason;

                if ($type === SelectionDecisionType::NotSelected && $reason === null) {
                    throw new BusinessValidationException(
                        'SELECTION_REASON_REQUIRED',
                        'A reason is required when a project is not selected.',
                        ['decisions' => ["Give a reason for not selecting project {$proposalId}."]],
                    );
                }

                $incoming[$proposalId] = ['type' => $type, 'reason' => $reason];
                $merged[$proposalId] = $type;
            }

            $ranks = $entries->map(static fn (RankingEntry $entry): ?int => $entry->rank)->all();
            $deviating = $this->orderEvaluator->deviations($ranks, $merged);
            $deviatingInRequest = array_values(array_intersect($deviating, array_keys($incoming)));

            if ($deviating !== [] && ! $rules->hopeMayDeviateFromOrder) {
                throw new BusinessValidationException(
                    'SELECTION_ORDER_DEVIATION',
                    'This selection skips a better-ranked project. The ranking method in force does not allow the HoPE to depart from ranking order (decision register, open item 2).',
                    ['decisions' => array_map(static fn (string $id): string => "Project {$id} is selected while a better-ranked project is not.", $deviating)],
                );
            }

            foreach ($deviatingInRequest as $proposalId) {
                if ($incoming[$proposalId]['type'] === SelectionDecisionType::Selected && $incoming[$proposalId]['reason'] === null) {
                    throw new BusinessValidationException(
                        'SELECTION_REASON_REQUIRED',
                        'A reason is required when a selection departs from ranking order.',
                        ['decisions' => ["Give a reason for selecting project {$proposalId} out of ranking order."]],
                    );
                }
            }

            $now = $this->clock->now();
            $written = 0;

            foreach ($incoming as $proposalId => $input) {
                $previous = $current->get($proposalId);

                if ($previous !== null
                    && $previous->decision === $input['type']->value
                    && $previous->reason === $input['reason']) {
                    continue;
                }

                $decision = SelectionDecision::query()->create([
                    'id' => Ulid::generate()->toString(),
                    'budget_call_id' => $locked->budget_call_id,
                    'project_ranking_id' => $locked->id,
                    'project_proposal_id' => $proposalId,
                    'rank_at_decision' => $entries->get($proposalId)->rank,
                    'decision' => $input['type']->value,
                    'reason' => $input['reason'],
                    'deviates_from_ranking' => in_array($proposalId, $deviating, true),
                    'supersedes_id' => $previous?->id,
                    'decided_by' => $actor->id,
                    'decided_at' => $now,
                ]);

                $this->auditRecorder->record(new AuditRecord(
                    actorType: 'internal_user',
                    actorId: (string) $actor->id,
                    action: 'planning.selection.recorded',
                    entityType: 'selection_decision',
                    entityId: $decision->id,
                    officeId: $agencyOfficeId,
                    oldData: $previous === null ? null : [
                        'selection_decision_id' => $previous->id,
                        'decision' => $previous->decision,
                    ],
                    newData: [
                        'project_ranking_id' => $locked->id,
                        'project_proposal_id' => $proposalId,
                        'rank_at_decision' => $decision->rank_at_decision,
                        'decision' => $decision->decision,
                        'deviates_from_ranking' => $decision->deviates_from_ranking,
                    ],
                    reason: $input['reason'],
                    requestId: $requestId,
                ));

                $written++;
            }

            if ($written === 0) {
                throw new BusinessValidationException(
                    'SELECTION_NO_CHANGE',
                    'Every decision in the request matches the decision already recorded.',
                    ['decisions' => ['Nothing to record.']],
                );
            }

            return $this->currentDecisions($locked);
        });
    }

    /** @return Collection<string, SelectionDecision> */
    public function currentDecisions(ProjectRanking $ranking): Collection
    {
        return SelectionDecision::query()
            ->current()
            ->with('decidedBy')
            ->where('project_ranking_id', $ranking->id)
            ->get()
            ->keyBy('project_proposal_id');
    }

    /** @return Collection<int, SelectionDecision> */
    public function history(ProjectRanking $ranking): Collection
    {
        return SelectionDecision::query()
            ->with('decidedBy')
            ->where('project_ranking_id', $ranking->id)
            ->orderBy('decided_at')
            ->orderBy('id')
            ->get();
    }

    private function hasAppInProgress(string $budgetCallId): bool
    {
        return AppVersion::query()
            ->where('budget_call_id', $budgetCallId)
            ->where('app_type', AppType::Indicative->value)
            ->whereHas('workflowInstance', fn ($query) => $query->where('current_state', '!=', 'locked'))
            ->exists();
    }

    private function agencyOfficeId(): int
    {
        return (int) Office::query()->where('code', 'BRHMC')->firstOrFail()->id;
    }
}

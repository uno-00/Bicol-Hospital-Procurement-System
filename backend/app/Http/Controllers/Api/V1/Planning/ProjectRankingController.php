<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\HopeSelectionService;
use App\Application\Planning\ProjectRankingService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\ProjectRanking;
use App\Models\RankingEntry;
use App\Models\SelectionDecision;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class ProjectRankingController extends Controller
{
    public function showForBudgetCall(string $budgetCall, ProjectRankingService $rankings, HopeSelectionService $selections): JsonResponse
    {
        return ApiResponse::data(self::payload($rankings->findForBudgetCall($budgetCall), $rankings, $selections));
    }

    public function store(string $budgetCall, Request $request, ProjectRankingService $rankings, HopeSelectionService $selections): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $ranking = $rankings->create($budgetCall, $user, $request->attributes->get(AssignRequestId::ATTRIBUTE));

        return ApiResponse::data(self::payload($ranking, $rankings, $selections), status: 201);
    }

    public function show(string $ranking, ProjectRankingService $rankings, HopeSelectionService $selections): JsonResponse
    {
        return ApiResponse::data(self::payload($rankings->find($ranking), $rankings, $selections));
    }

    public function recordEntries(string $ranking, Request $request, ProjectRankingService $rankings, HopeSelectionService $selections): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'entries' => ['required', 'array', 'min:1'],
            'entries.*.project_proposal_id' => ['required', 'string', 'size:26'],
            'entries.*.rank' => ['nullable', 'integer', 'min:1'],
            'entries.*.score' => ['nullable', 'numeric'],
            'entries.*.remarks' => ['nullable', 'string', 'max:2000'],
        ]);

        $record = $rankings->recordEntries(
            ranking: $rankings->find($ranking),
            entries: $validated['entries'],
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data(self::payload($record, $rankings, $selections));
    }

    public function complete(string $ranking, Request $request, ProjectRankingService $rankings, HopeSelectionService $selections): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $record = $rankings->complete(
            ranking: $rankings->find($ranking),
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data(self::payload($record, $rankings, $selections));
    }

    /** @return array<string, mixed> */
    public static function payload(ProjectRanking $ranking, ProjectRankingService $rankings, HopeSelectionService $selections): array
    {
        $ranking->loadMissing(['entries.projectProposal', 'entries.office', 'policyVersion.policy']);
        $current = $selections->currentDecisions($ranking);

        return [
            'id' => $ranking->id,
            'budget_call_id' => $ranking->budget_call_id,
            'source_ppmp_version_id' => $ranking->source_ppmp_version_id,
            'status' => $ranking->status,
            'record_version' => $ranking->record_version,
            'ranking_method' => [
                'legal_policy_version_id' => $ranking->legal_policy_version_id,
                'policy_code' => $ranking->policyVersion?->policy?->code,
                'version_number' => $ranking->policyVersion?->version_number,
                'legal_source' => $ranking->policyVersion?->legal_source,
                'rules' => $rankings->rules($ranking)->toArray(),
            ],
            'completed_by' => $ranking->completed_by,
            'completed_at' => $ranking->completed_at?->toIso8601String(),
            'final_order' => $ranking->final_order,
            'final_order_hash' => $ranking->final_order_hash,
            'entries' => $ranking->entries->map(static function (RankingEntry $entry) use ($current): array {
                /** @var SelectionDecision|null $decision */
                $decision = $current->get($entry->project_proposal_id);

                return [
                    'id' => $entry->id,
                    'project_proposal_id' => $entry->project_proposal_id,
                    'business_number' => $entry->projectProposal?->business_number,
                    'title' => $entry->projectProposal?->title,
                    'office_id' => $entry->office_id,
                    'office_name' => $entry->office?->name,
                    'total_amount' => (string) $entry->total_amount,
                    'rank' => $entry->rank,
                    'score' => $entry->score === null ? null : (string) $entry->score,
                    'remarks' => $entry->remarks,
                    'recorded_by' => $entry->recorded_by,
                    'recorded_at' => $entry->recorded_at?->toIso8601String(),
                    'selection' => $decision === null ? null : HopeSelectionController::decisionPayload($decision),
                ];
            })->values()->all(),
        ];
    }
}

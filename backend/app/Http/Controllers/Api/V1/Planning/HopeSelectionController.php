<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\HopeSelectionService;
use App\Application\Planning\ProjectRankingService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\SelectionDecision;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class HopeSelectionController extends Controller
{
    public function index(string $ranking, ProjectRankingService $rankings, HopeSelectionService $selections): JsonResponse
    {
        $record = $rankings->find($ranking);

        return ApiResponse::data([
            'project_ranking_id' => $record->id,
            'current' => $selections->currentDecisions($record)
                ->values()
                ->map(static fn (SelectionDecision $decision): array => self::decisionPayload($decision))
                ->all(),
            'history' => $selections->history($record)
                ->map(static fn (SelectionDecision $decision): array => self::decisionPayload($decision))
                ->all(),
        ]);
    }

    public function store(string $ranking, Request $request, ProjectRankingService $rankings, HopeSelectionService $selections): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'decisions' => ['required', 'array', 'min:1'],
            'decisions.*.project_proposal_id' => ['required', 'string', 'size:26'],
            'decisions.*.decision' => ['required', 'string', 'in:selected,not_selected'],
            'decisions.*.reason' => ['nullable', 'string', 'max:2000'],
        ]);

        $record = $rankings->find($ranking);
        $selections->record($record, $validated['decisions'], $user, $request->attributes->get(AssignRequestId::ATTRIBUTE));

        return ApiResponse::data(ProjectRankingController::payload($rankings->find($ranking), $rankings, $selections));
    }

    /** @return array<string, mixed> */
    public static function decisionPayload(SelectionDecision $decision): array
    {
        return [
            'id' => $decision->id,
            'project_proposal_id' => $decision->project_proposal_id,
            'rank_at_decision' => $decision->rank_at_decision,
            'decision' => $decision->decision,
            'reason' => $decision->reason,
            'deviates_from_ranking' => $decision->deviates_from_ranking,
            'supersedes_id' => $decision->supersedes_id,
            'decided_by' => $decision->decided_by,
            'decided_by_name' => $decision->decidedBy?->name,
            'decided_at' => $decision->decided_at?->toIso8601String(),
        ];
    }
}

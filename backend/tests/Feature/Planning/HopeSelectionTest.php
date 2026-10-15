<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use App\Models\AuditEvent;
use App\Models\User;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class HopeSelectionTest extends PlanningTestCase
{
    #[Test]
    public function selection_waits_for_a_completed_ranking(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        $ranking = $this->createRanking($context['call_id'])->assertCreated();

        $this->recordSelections($ranking->json('data.id'), [
            ['project_proposal_id' => $context['proposal_ids'][0], 'decision' => 'selected'],
        ])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'RANKING_NOT_COMPLETED');
    }

    #[Test]
    public function hope_records_selected_and_not_selected_projects(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        [$first, $second] = $context['proposal_ids'];
        $rankingId = $this->rankAndComplete($context['call_id'], [$first, $second]);

        $this->recordSelections($rankingId, [
            ['project_proposal_id' => $first, 'decision' => 'selected'],
            ['project_proposal_id' => $second, 'decision' => 'not_selected', 'reason' => 'Deferred to next fiscal year.'],
        ])
            ->assertOk()
            ->assertJsonPath('data.entries.0.selection.decision', 'selected')
            ->assertJsonPath('data.entries.1.selection.decision', 'not_selected')
            ->assertJsonPath('data.entries.1.selection.reason', 'Deferred to next fiscal year.');

        $this->assertSame(2, AuditEvent::query()->where('action', 'planning.selection.recorded')->count());
    }

    #[Test]
    public function not_selecting_a_project_requires_a_reason(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        $rankingId = $this->rankAndComplete($context['call_id'], $context['proposal_ids']);

        $this->recordSelections($rankingId, [
            ['project_proposal_id' => $context['proposal_ids'][1], 'decision' => 'not_selected'],
        ])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'SELECTION_REASON_REQUIRED');
    }

    #[Test]
    public function skipping_a_better_ranked_project_is_refused_by_default(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        [$first, $second] = $context['proposal_ids'];
        $rankingId = $this->rankAndComplete($context['call_id'], [$first, $second]);

        $this->recordSelections($rankingId, [
            ['project_proposal_id' => $first, 'decision' => 'not_selected', 'reason' => 'Not a priority.'],
            ['project_proposal_id' => $second, 'decision' => 'selected'],
        ])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'SELECTION_ORDER_DEVIATION');
    }

    #[Test]
    public function deviation_is_recorded_with_reason_when_the_method_allows_it(): void
    {
        $this->activateRankingMethod(['hope_may_deviate_from_order' => true]);
        $context = $this->preparePlanningReadyForRanking();
        [$first, $second] = $context['proposal_ids'];
        $rankingId = $this->rankAndComplete($context['call_id'], [$first, $second]);

        $decisions = [
            ['project_proposal_id' => $first, 'decision' => 'not_selected', 'reason' => 'Not a priority.'],
            ['project_proposal_id' => $second, 'decision' => 'selected'],
        ];

        $this->recordSelections($rankingId, $decisions)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'SELECTION_REASON_REQUIRED');

        $decisions[1]['reason'] = 'Urgent patient-safety need.';

        $this->recordSelections($rankingId, $decisions)
            ->assertOk()
            ->assertJsonPath('data.entries.1.selection.deviates_from_ranking', true);
    }

    #[Test]
    public function changing_a_decision_supersedes_it_and_keeps_history(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        [$first, $second] = $context['proposal_ids'];
        $rankingId = $this->rankAndComplete($context['call_id'], [$first, $second]);

        $this->recordSelections($rankingId, [
            ['project_proposal_id' => $first, 'decision' => 'selected'],
            ['project_proposal_id' => $second, 'decision' => 'selected'],
        ])->assertOk();

        $this->recordSelections($rankingId, [
            ['project_proposal_id' => $second, 'decision' => 'not_selected', 'reason' => 'Budget ceiling reached.'],
        ])->assertOk();

        $this->actingAs($this->hope, 'internal');
        $selections = $this->getJson('/api/v1/planning/rankings/'.$rankingId.'/selections')
            ->assertOk()
            ->assertJsonCount(2, 'data.current')
            ->assertJsonCount(3, 'data.history');

        $current = collect($selections->json('data.current'))->keyBy('project_proposal_id');
        $this->assertSame('not_selected', $current[$second]['decision']);
        $this->assertNotNull($current[$second]['supersedes_id']);

        $this->recordSelections($rankingId, [
            ['project_proposal_id' => $second, 'decision' => 'not_selected', 'reason' => 'Budget ceiling reached.'],
        ])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'SELECTION_NO_CHANGE');
    }

    #[Test]
    public function platform_administrator_cannot_record_selection_even_with_the_permission(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        $rankingId = $this->rankAndComplete($context['call_id'], $context['proposal_ids']);

        $admin = User::query()->where('email', 'admin@bpms.local')->firstOrFail();
        $this->grantPermission($admin, 'planning.selection.record');

        $this->recordSelections($rankingId, [
            ['project_proposal_id' => $context['proposal_ids'][0], 'decision' => 'selected'],
        ], $admin)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PLATFORM_ADMIN_RESTRICTED');
    }

    #[Test]
    public function planning_officer_cannot_record_hope_selection(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        $rankingId = $this->rankAndComplete($context['call_id'], $context['proposal_ids']);

        $this->recordSelections($rankingId, [
            ['project_proposal_id' => $context['proposal_ids'][0], 'decision' => 'selected'],
        ], $this->planningOfficer)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');
    }
}

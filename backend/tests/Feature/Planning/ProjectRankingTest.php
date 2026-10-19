<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use App\Domain\Identity\OfficeScopeType;
use App\Models\AuditEvent;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class ProjectRankingTest extends PlanningTestCase
{
    #[Test]
    public function ranking_cannot_start_until_brhmc_configures_a_ranking_method(): void
    {
        $context = $this->preparePlanningReadyForRanking();

        $this->createRanking($context['call_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'RANKING_METHOD_NOT_CONFIGURED');
    }

    #[Test]
    public function ranking_requires_the_bp202_wfp_package_first(): void
    {
        $this->activateRankingMethod();
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $this->approveProposal($context['proposal_id'], $context['create']->json('data.workflow.record_version'));
        $this->consolidateDivisionPpmp($context['call_id']);
        $ppmp = $this->createAgencyPpmp($context['call_id'])->assertCreated();
        $this->consolidatePpmp($ppmp->json('data.id'), $ppmp->json('data.record_version'))->assertOk();

        $this->createRanking($context['call_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'BP202_WFP_NOT_READY');
    }

    #[Test]
    public function ranking_round_lists_every_eligible_project_and_pins_the_method_version(): void
    {
        $method = $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking(3);

        $this->createRanking($context['call_id'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.ranking_method.legal_policy_version_id', $method->id)
            ->assertJsonPath('data.ranking_method.rules.ties_allowed', false)
            ->assertJsonCount(3, 'data.entries');

        $this->createRanking($context['call_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'RANKING_ROUND_EXISTS');
    }

    #[Test]
    public function completing_requires_a_rank_for_every_project(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        $ranking = $this->createRanking($context['call_id'])->assertCreated();

        $recorded = $this->recordRanks($ranking->json('data.id'), [
            ['project_proposal_id' => $context['proposal_ids'][0], 'rank' => 1],
        ], $ranking->json('data.record_version'))->assertOk();

        $this->completeRanking($ranking->json('data.id'), $recorded->json('data.record_version'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'RANKING_INCOMPLETE');
    }

    #[Test]
    public function ties_are_refused_unless_the_ranking_method_allows_them(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        $ranking = $this->createRanking($context['call_id'])->assertCreated();

        $recorded = $this->recordRanks($ranking->json('data.id'), [
            ['project_proposal_id' => $context['proposal_ids'][0], 'rank' => 1],
            ['project_proposal_id' => $context['proposal_ids'][1], 'rank' => 1],
        ], $ranking->json('data.record_version'))->assertOk();

        $this->completeRanking($ranking->json('data.id'), $recorded->json('data.record_version'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'RANKING_INCOMPLETE');
    }

    #[Test]
    public function ties_complete_when_the_ranking_method_allows_them(): void
    {
        $this->activateRankingMethod(['ties_allowed' => true]);
        $context = $this->preparePlanningReadyForRanking();
        $ranking = $this->createRanking($context['call_id'])->assertCreated();

        $recorded = $this->recordRanks($ranking->json('data.id'), [
            ['project_proposal_id' => $context['proposal_ids'][0], 'rank' => 1],
            ['project_proposal_id' => $context['proposal_ids'][1], 'rank' => 1],
        ], $ranking->json('data.record_version'))->assertOk();

        $this->completeRanking($ranking->json('data.id'), $recorded->json('data.record_version'))
            ->assertOk()
            ->assertJsonPath('data.status', 'completed');
    }

    #[Test]
    public function completed_ranking_freezes_its_order_and_cannot_be_changed(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        $order = [$context['proposal_ids'][1], $context['proposal_ids'][0]];
        $rankingId = $this->rankAndComplete($context['call_id'], $order);

        $this->actingAs($this->planningOfficer, 'internal');
        $show = $this->getJson('/api/v1/planning/rankings/'.$rankingId)
            ->assertOk()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.final_order.0.project_proposal_id', $order[0])
            ->assertJsonPath('data.final_order.1.project_proposal_id', $order[1]);

        $this->assertSame(64, strlen((string) $show->json('data.final_order_hash')));

        $this->recordRanks($rankingId, [
            ['project_proposal_id' => $order[0], 'rank' => 2],
        ], $show->json('data.record_version'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'RANKING_ALREADY_COMPLETED');

        $this->assertTrue(AuditEvent::query()
            ->where('action', 'planning.ranking.completed')
            ->where('entity_id', $rankingId)
            ->exists());
    }

    #[Test]
    public function user_without_ranking_permission_is_refused(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();

        $this->createRanking($context['call_id'], $this->proponent)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');
    }

    #[Test]
    public function hope_limited_to_own_office_cannot_rank_agency_projects(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();

        $divisionRanker = User::query()->create([
            'name' => 'Division Ranker',
            'email' => 'divisionranker@bpms.local',
            'password' => 'password',
            'office_id' => $this->proponent->office_id,
            'auth_status' => 'active',
        ]);

        UserRole::query()->create([
            'user_id' => $divisionRanker->id,
            'role_id' => Role::query()->where('code', 'hope')->firstOrFail()->id,
            'effective_from' => '2026-01-01',
        ]);

        UserOfficeScope::query()->create([
            'user_id' => $divisionRanker->id,
            'scope_type' => OfficeScopeType::OwnOffice->value,
            'office_id' => $this->proponent->office_id,
            'effective_from' => '2026-01-01',
        ]);

        $this->createRanking($context['call_id'], $divisionRanker)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'SCOPE_DENIED');
    }
}

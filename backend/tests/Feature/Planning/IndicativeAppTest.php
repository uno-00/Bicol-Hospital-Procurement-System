<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use App\Models\AppVersion;
use App\Models\AuditEvent;
use App\Models\GateOverride;
use App\Models\GateResult;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class IndicativeAppTest extends PlanningTestCase
{
    #[Test]
    public function app_cannot_be_generated_before_every_ranked_project_has_a_decision(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();
        $rankingId = $this->rankAndComplete($context['call_id'], $context['proposal_ids']);

        $this->recordSelections($rankingId, [
            ['project_proposal_id' => $context['proposal_ids'][0], 'decision' => 'selected'],
        ])->assertOk();

        $this->generateIndicativeApp($context['call_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'SELECTION_INCOMPLETE');
    }

    #[Test]
    public function app_cannot_be_generated_before_ranking_is_completed(): void
    {
        $context = $this->preparePlanningReadyForRanking();

        $this->generateIndicativeApp($context['call_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'RANKING_NOT_COMPLETED');
    }

    #[Test]
    public function app_includes_only_selected_projects_in_rank_order_with_traceability(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking(3);
        [$a, $b, $c] = $context['proposal_ids'];
        $rankingId = $this->rankAndComplete($context['call_id'], [$b, $a, $c]);

        $this->recordSelections($rankingId, [
            ['project_proposal_id' => $b, 'decision' => 'selected'],
            ['project_proposal_id' => $a, 'decision' => 'selected'],
            ['project_proposal_id' => $c, 'decision' => 'not_selected', 'reason' => 'Lowest priority.'],
        ])->assertOk();

        $app = $this->generateIndicativeApp($context['call_id'])
            ->assertCreated()
            ->assertJsonPath('data.app_type', 'indicative')
            ->assertJsonPath('data.version_number', 1)
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.project_ranking_id', $rankingId)
            ->assertJsonCount(2, 'data.items')
            ->assertJsonPath('data.items.0.project_proposal_id', $b)
            ->assertJsonPath('data.items.0.project_rank', 1)
            ->assertJsonPath('data.items.1.project_proposal_id', $a)
            ->assertJsonPath('data.total_amount', '1200000.00');

        $this->assertStringStartsWith('IAPP-2027-', (string) $app->json('data.business_number'));
        $this->assertNotNull($app->json('data.items.0.indicative_ppmp_item_id'));
        $this->assertNotNull($app->json('data.items.0.selection_decision_id'));

        $this->generateIndicativeApp($context['call_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'APP_EXISTS');
    }

    #[Test]
    public function approval_is_blocked_while_the_epa_rule_is_undefined(): void
    {
        $context = $this->prepareSelectedProjects();
        $app = $this->generateIndicativeApp($context['call_id'])->assertCreated();
        $appId = $app->json('data.id');
        $version = $app->json('data.workflow.record_version');

        $this->transitionApp($this->bacSecretariat, $appId, 'submit', $version)->assertOk();
        $this->transitionApp($this->budgetOfficer, $appId, 'review', $version + 1)->assertOk();

        $this->transitionApp($this->hope, $appId, 'approve', $version + 2)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'GATE_BLOCKED');
    }

    #[Test]
    public function configured_epa_requires_an_authorized_confirmation_with_reason(): void
    {
        $context = $this->prepareSelectedProjects();
        $this->activatePolicy('planning.epa');
        $app = $this->generateIndicativeApp($context['call_id'])->assertCreated();
        $appId = $app->json('data.id');
        $version = $app->json('data.workflow.record_version');

        $this->transitionApp($this->bacSecretariat, $appId, 'submit', $version)->assertOk();
        $this->transitionApp($this->budgetOfficer, $appId, 'review', $version + 1)->assertOk();

        $this->transitionApp($this->hope, $appId, 'approve', $version + 2)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'GATE_OVERRIDE_REQUIRED');

        $this->transitionApp($this->hope, $appId, 'approve', $version + 2, ['override_reason' => 'EPA confirmed.'])
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');

        $this->grantPermission($this->hope, 'workflow.gate.override');

        $this->transitionApp($this->hope, $appId, 'approve', $version + 2, ['override_reason' => 'EPA confirmed.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'approved');

        $gate = GateResult::query()->where('gate_code', 'planning.app.epa')->where('outcome', 'override_required')->firstOrFail();
        $this->assertTrue(GateOverride::query()->where('gate_result_id', $gate->id)->exists());
    }

    #[Test]
    public function budget_review_comes_before_hope_approval_and_steps_cannot_be_skipped(): void
    {
        $context = $this->prepareSelectedProjects();
        $app = $this->generateIndicativeApp($context['call_id'])->assertCreated();
        $appId = $app->json('data.id');
        $version = $app->json('data.workflow.record_version');

        $this->transitionApp($this->bacSecretariat, $appId, 'lock', $version)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'TRANSITION_UNKNOWN');

        $this->transitionApp($this->bacSecretariat, $appId, 'submit', $version)->assertOk();

        // The HoPE cannot approve before the Budget Officer has reviewed it.
        $this->transitionApp($this->hope, $appId, 'approve', $version + 1)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'TRANSITION_UNKNOWN');

        $this->transitionApp($this->bacSecretariat, $appId, 'review', $version + 1)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');

        $this->transitionApp($this->budgetOfficer, $appId, 'review', $version + 1)
            ->assertOk()
            ->assertJsonPath('data.status', 'reviewed');

        $this->transitionApp($this->budgetOfficer, $appId, 'approve', $version + 2)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');
    }

    #[Test]
    public function locking_records_who_when_and_a_content_hash_and_freezes_selection_meanwhile(): void
    {
        $context = $this->prepareSelectedProjects();
        $this->activatePolicy('planning.epa');
        $this->grantPermission($this->hope, 'workflow.gate.override');

        $app = $this->generateIndicativeApp($context['call_id'])->assertCreated();
        $appId = $app->json('data.id');

        $this->recordSelections($context['ranking_id'], [
            ['project_proposal_id' => $context['proposal_ids'][1], 'decision' => 'not_selected', 'reason' => 'Change of plan.'],
        ])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'SELECTION_LOCKED_BY_APP');

        $this->lockGeneratedApp($appId, $app->json('data.workflow.record_version'));

        $this->actingAs($this->bacSecretariat, 'internal');
        $locked = $this->getJson('/api/v1/planning/indicative-app/'.$appId)
            ->assertOk()
            ->assertJsonPath('data.status', 'locked')
            ->assertJsonPath('data.locked_by', $this->bacSecretariat->id);

        $this->assertSame(64, strlen((string) $locked->json('data.content_hash')));
        $this->assertNotNull($locked->json('data.locked_at'));
        $this->assertTrue(AuditEvent::query()->where('action', 'planning.app.locked')->where('entity_id', $appId)->exists());
    }

    #[Test]
    public function locked_app_changes_only_through_a_revision_that_supersedes_it(): void
    {
        $context = $this->prepareLockedApp();
        $firstId = $context['app_id'];
        $originalHash = AppVersion::query()->findOrFail($firstId)->content_hash;

        $this->recordSelections($context['ranking_id'], [
            ['project_proposal_id' => $context['proposal_ids'][1], 'decision' => 'not_selected', 'reason' => 'Funding reprioritised.'],
        ])->assertOk();

        $this->actingAs($this->bacSecretariat, 'internal');

        $this->postJson('/api/v1/planning/indicative-app/'.$firstId.'/revise', [])
            ->assertUnprocessable();

        $revision = $this->postJson('/api/v1/planning/indicative-app/'.$firstId.'/revise', [
            'reason' => 'HoPE withdrew one project.',
        ])
            ->assertCreated()
            ->assertJsonPath('data.version_number', 2)
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.supersedes_app_version_id', $firstId)
            ->assertJsonPath('data.revision.reason', 'HoPE withdrew one project.')
            ->assertJsonCount(1, 'data.items');

        $this->getJson('/api/v1/planning/indicative-app/'.$firstId)
            ->assertOk()
            ->assertJsonPath('data.status', 'locked')
            ->assertJsonPath('data.content_hash', $originalHash)
            ->assertJsonPath('data.superseded_by_app_version_id', $revision->json('data.id'))
            ->assertJsonCount(2, 'data.items');

        $this->postJson('/api/v1/planning/indicative-app/'.$firstId.'/revise', ['reason' => 'Again.'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'APP_ALREADY_SUPERSEDED');
    }

    #[Test]
    public function draft_app_cannot_be_revised(): void
    {
        $context = $this->prepareSelectedProjects();
        $app = $this->generateIndicativeApp($context['call_id'])->assertCreated();

        $this->actingAs($this->bacSecretariat, 'internal');

        $this->postJson('/api/v1/planning/indicative-app/'.$app->json('data.id').'/revise', ['reason' => 'Early change.'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'APP_NOT_REVISABLE');
    }
}

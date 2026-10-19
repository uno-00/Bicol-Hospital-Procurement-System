<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class ReasonRequiredTest extends PlanningTestCase
{
    #[Test]
    public function returning_or_rejecting_a_proposal_needs_a_reason(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $proposalId = $context['proposal_id'];
        $this->transitionProposal($this->proponent, $proposalId, 'submit', $context['create']->json('data.workflow.record_version'))->assertOk();

        $this->transitionProposal($this->divisionHead, $proposalId, 'return', 2)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'REASON_REQUIRED');

        $this->transitionProposal($this->divisionHead, $proposalId, 'reject', 2, '   ')
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'REASON_REQUIRED');

        $this->actingAs($this->divisionHead, 'internal');
        $actions = collect($this->getJson('/api/v1/planning/proposals/'.$proposalId)->json('data.workflow.permitted_actions'))
            ->keyBy('code');

        $this->assertTrue($actions['return']['reason_required']);
        $this->assertFalse($actions['endorse']['reason_required']);

        $this->transitionProposal($this->divisionHead, $proposalId, 'return', 2, 'Clarify the TOR scope.')
            ->assertOk();
    }

    #[Test]
    public function returning_an_indicative_app_needs_a_reason(): void
    {
        $context = $this->prepareSelectedProjects();
        $app = $this->generateIndicativeApp($context['call_id'])->assertCreated();
        $appId = $app->json('data.id');
        $version = $app->json('data.workflow.record_version');

        $this->transitionApp($this->bacSecretariat, $appId, 'submit', $version)->assertOk();

        $this->transitionApp($this->budgetOfficer, $appId, 'return', $version + 1)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'REASON_REQUIRED');

        $this->transitionApp($this->budgetOfficer, $appId, 'return', $version + 1, ['reason' => 'Check line 2 amounts.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'returned');

        $this->transitionApp($this->bacSecretariat, $appId, 'submit', $version + 2)->assertOk();
        $this->transitionApp($this->budgetOfficer, $appId, 'review', $version + 3)->assertOk();

        $this->transitionApp($this->hope, $appId, 'return', $version + 4)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'REASON_REQUIRED');

        $this->transitionApp($this->hope, $appId, 'return', $version + 4, ['reason' => 'Defer line 1 to next year.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'returned');
    }
}

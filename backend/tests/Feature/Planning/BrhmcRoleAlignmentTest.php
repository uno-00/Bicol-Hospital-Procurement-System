<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

/**
 * Phase 1 duties follow BRHMC's returned information request:
 * B2a (HoPE ranks), B3 (Budget Officer, BAC Secretariat, Division Head
 * duties), C1 (HGDG optional), C2 (Budget approves proposals) and C4
 * (Budget Officer runs the Budget Call, which needs a memorandum).
 */
final class BrhmcRoleAlignmentTest extends PlanningTestCase
{
    #[Test]
    public function budget_call_cannot_open_without_a_memorandum(): void
    {
        $call = $this->createBudgetCall($this->budgetOfficer)->assertCreated();

        $this->actingAs($this->budgetOfficer, 'internal');
        $this->postJson(
            '/api/v1/planning/budget-calls/'.$call->json('data.id').'/open',
            [],
            ['If-Match' => '"'.$call->json('data.record_version').'"'],
        )
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'BUDGET_CALL_MEMORANDUM_REQUIRED');

        $memo = $this->attachMemorandum($this->budgetOfficer, $call->json('data.id'), $call->json('data.record_version'))
            ->assertCreated()
            ->assertJsonPath('data.memorandum.latest_version.original_filename', 'budget-call-memorandum.pdf');

        $this->postJson(
            '/api/v1/planning/budget-calls/'.$call->json('data.id').'/open',
            [],
            ['If-Match' => '"'.$memo->json('data.record_version').'"'],
        )
            ->assertOk()
            ->assertJsonPath('data.status', 'open');
    }

    #[Test]
    public function planning_officer_no_longer_runs_the_budget_call_or_approves_proposals(): void
    {
        $this->createBudgetCall($this->planningOfficer)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');

        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $proposalId = $context['proposal_id'];
        $this->transitionProposal($this->proponent, $proposalId, 'submit', $context['create']->json('data.workflow.record_version'))->assertOk();
        $this->transitionProposal($this->divisionHead, $proposalId, 'endorse', 2)->assertOk();

        $this->transitionProposal($this->planningOfficer, $proposalId, 'approve', 3)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');

        $this->transitionProposal($this->budgetOfficer, $proposalId, 'approve', 3)
            ->assertOk()
            ->assertJsonPath('data.workflow.current_state', 'approved');
    }

    #[Test]
    public function hgdg_is_optional_but_market_scoping_tor_and_wfp_are_required(): void
    {
        $call = $this->createBudgetCall($this->budgetOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->budgetOfficer, $callId, $call->json('data.record_version'))->assertOk();

        $withoutHgdg = $this->createProposal($this->proponent, $callId, [
            'sections' => [
                'market_scoping' => ['summary' => 'Market scoping complete'],
                'tor' => ['scope' => 'Terms of reference complete'],
                'wfp' => ['summary' => 'Work and financial plan complete'],
            ],
        ])->assertCreated();

        $this->transitionProposal($this->proponent, $withoutHgdg->json('data.id'), 'submit', $withoutHgdg->json('data.workflow.record_version'))
            ->assertOk();

        $withoutTor = $this->createProposal($this->proponent, $callId, [
            'sections' => [
                'market_scoping' => ['summary' => 'Market scoping complete'],
                'wfp' => ['summary' => 'Work and financial plan complete'],
            ],
        ])->assertCreated();

        $this->transitionProposal($this->proponent, $withoutTor->json('data.id'), 'submit', $withoutTor->json('data.workflow.record_version'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'GATE_BLOCKED');
    }

    #[Test]
    public function bac_secretariat_consolidates_the_agency_ppmp_and_budget_officer_generates_bp202(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $this->approveProposal($context['proposal_id'], $context['create']->json('data.workflow.record_version'));

        $this->actingAs($this->planningOfficer, 'internal');
        $this->postJson('/api/v1/planning/indicative-ppmp', ['budget_call_id' => $context['call_id'], 'scope' => 'agency'])
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');

        $this->consolidateDivisionPpmp($context['call_id']);
        $ppmp = $this->createAgencyPpmp($context['call_id'])->assertCreated();
        $this->consolidatePpmp($ppmp->json('data.id'), $ppmp->json('data.record_version'))->assertOk();

        $this->actingAs($this->bacSecretariat, 'internal');
        $this->postJson('/api/v1/planning/budget-calls/'.$context['call_id'].'/bp202-wfp/generate')
            ->assertForbidden();

        $this->generateBp202Wfp($context['call_id'])->assertCreated();
    }

    #[Test]
    public function hope_enters_the_ranks_and_the_planning_officer_cannot(): void
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking();

        $this->createRanking($context['call_id'], $this->planningOfficer)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');

        $this->createRanking($context['call_id'], $this->hope)->assertCreated();
    }
}

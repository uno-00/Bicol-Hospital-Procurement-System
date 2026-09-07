<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use App\Models\AuditEvent;
use App\Models\BudgetCall;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class PlanningFoundationTest extends PlanningTestCase
{
    #[Test]
    public function only_one_budget_call_can_be_open_at_a_time(): void
    {
        $first = $this->createBudgetCall($this->planningOfficer, 2027, 'First call');
        $first->assertCreated();
        $firstId = $first->json('data.id');

        $this->openBudgetCall($this->planningOfficer, $firstId, $first->json('data.record_version'))
            ->assertOk()
            ->assertJsonPath('data.status', 'open');

        $second = $this->createBudgetCall($this->planningOfficer, 2028, 'Second call');
        $second->assertCreated();
        $secondId = $second->json('data.id');

        $this->openBudgetCall($this->planningOfficer, $secondId, $second->json('data.record_version'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'BUDGET_CALL_ALREADY_OPEN');
    }

    #[Test]
    public function proposal_cannot_be_created_when_budget_call_is_not_open(): void
    {
        $call = $this->createBudgetCall($this->planningOfficer);
        $call->assertCreated();

        $this->createProposal($this->proponent, $call->json('data.id'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'BUDGET_CALL_NOT_OPEN');
    }

    #[Test]
    public function proponent_can_create_and_submit_proposal_with_planning_sections(): void
    {
        $call = $this->createBudgetCall($this->planningOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->planningOfficer, $callId, $call->json('data.record_version'))->assertOk();

        $create = $this->createProposal($this->proponent, $callId, [
            'sections' => [
                'hgdg' => ['summary' => 'Initial HGDG notes'],
                'market_scoping' => ['summary' => 'Initial market scoping notes'],
                'tor' => ['scope' => 'Equipment procurement TOR draft'],
                'wfp' => ['summary' => 'Initial WFP notes'],
            ],
        ]);

        $create->assertCreated()
            ->assertJsonPath('data.structure_type', 'single')
            ->assertJsonPath('data.workflow.current_state', 'draft')
            ->assertJsonCount(4, 'data.planning_sections')
            ->assertJsonPath('data.year_amounts.0.fiscal_year', 2027);

        $proposalId = $create->json('data.id');
        $workflowVersion = $create->json('data.workflow.record_version');

        $submit = $this->transitionProposal($this->proponent, $proposalId, 'submit', $workflowVersion);
        $submit->assertOk()
            ->assertJsonPath('data.workflow.current_state', 'submitted');

        $this->assertTrue(
            AuditEvent::query()->where('action', 'planning.proposal.created')->exists(),
        );
    }

    #[Test]
    public function division_head_endorses_and_planning_reviewer_approves(): void
    {
        $call = $this->createBudgetCall($this->planningOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->planningOfficer, $callId, $call->json('data.record_version'))->assertOk();

        $create = $this->createProposal($this->proponent, $callId);
        $proposalId = $create->json('data.id');

        $this->transitionProposal($this->proponent, $proposalId, 'submit', $create->json('data.workflow.record_version'))
            ->assertOk();

        $this->transitionProposal($this->divisionHead, $proposalId, 'endorse', 2)
            ->assertOk()
            ->assertJsonPath('data.workflow.current_state', 'endorsed');

        $this->transitionProposal($this->planningReviewer, $proposalId, 'approve', 3)
            ->assertOk()
            ->assertJsonPath('data.workflow.current_state', 'approved');
    }

    #[Test]
    public function proponent_cannot_endorse_own_submission(): void
    {
        $call = $this->createBudgetCall($this->planningOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->planningOfficer, $callId, $call->json('data.record_version'))->assertOk();

        $create = $this->createProposal($this->proponent, $callId);
        $proposalId = $create->json('data.id');

        $this->transitionProposal($this->proponent, $proposalId, 'submit', $create->json('data.workflow.record_version'))
            ->assertOk();

        $proponentRole = \App\Models\Role::query()->where('code', 'project_proponent')->firstOrFail();
        $proponentRole->permissions()->syncWithoutDetaching([
            \App\Models\Permission::query()->where('code', 'planning.proposal.endorse')->value('id'),
        ]);

        $this->transitionProposal($this->proponent, $proposalId, 'endorse', 2)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'SEGREGATION_OF_DUTIES');
    }

    #[Test]
    public function submit_is_blocked_when_budget_call_is_closed(): void
    {
        $call = $this->createBudgetCall($this->planningOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->planningOfficer, $callId, $call->json('data.record_version'))->assertOk();

        $create = $this->createProposal($this->proponent, $callId);
        $proposalId = $create->json('data.id');

        BudgetCall::query()->whereKey($callId)->update(['status' => 'closed']);

        $this->transitionProposal($this->proponent, $proposalId, 'submit', $create->json('data.workflow.record_version'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'GATE_BLOCKED');
    }

    #[Test]
    public function multi_item_proposal_requires_line_items(): void
    {
        $call = $this->createBudgetCall($this->planningOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->planningOfficer, $callId, $call->json('data.record_version'))->assertOk();

        $this->createProposal($this->proponent, $callId, [
            'structure_type' => 'multi_item',
            'items' => [],
        ])->assertUnprocessable()
            ->assertJsonPath('error.code', 'PROPOSAL_ITEMS_REQUIRED');
    }
}

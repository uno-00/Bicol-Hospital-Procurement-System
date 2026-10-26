<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class IndicativePpmpTest extends PlanningTestCase
{
    #[Test]
    public function division_ppmp_consolidates_only_approved_proposals_for_that_office(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $callId = $context['call_id'];
        $proposalId = $context['proposal_id'];
        $officeId = $this->proponent->office_id;

        $this->approveProposal($proposalId, $context['create']->json('data.workflow.record_version'));

        $ppmp = $this->createDivisionPpmp($callId, (int) $officeId);
        $ppmp->assertCreated()
            ->assertJsonPath('data.scope', 'division');

        $ppmpId = $ppmp->json('data.id');

        $this->consolidatePpmp($ppmpId, $ppmp->json('data.record_version'))
            ->assertOk()
            ->assertJsonPath('data.status', 'consolidated')
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.project_proposal_id', $proposalId);
    }

    #[Test]
    public function a_proponent_generates_only_their_own_office_ppmp(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $ownOffice = (int) $this->proponent->office_id;
        $otherOffice = (int) \App\Models\Office::query()->where('id', '!=', $ownOffice)->whereNotNull('parent_id')->value('id');

        $this->actingAs($this->proponent, 'internal');

        $this->postJson('/api/v1/planning/indicative-ppmp', ['budget_call_id' => $context['call_id'], 'office_id' => $otherOffice, 'scope' => 'office'])
            ->assertForbidden()
            ->assertJsonPath('error.code', 'SCOPE_DENIED');

        $this->postJson('/api/v1/planning/indicative-ppmp', ['budget_call_id' => $context['call_id'], 'office_id' => $ownOffice, 'scope' => 'office'])
            ->assertCreated()
            ->assertJsonPath('data.office_id', $ownOffice);
    }

    #[Test]
    public function consolidate_fails_when_no_approved_proposals_exist(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $ppmp = $this->createDivisionPpmp($context['call_id'], (int) $this->proponent->office_id);
        $ppmp->assertCreated();

        $this->consolidatePpmp($ppmp->json('data.id'), $ppmp->json('data.record_version'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'PPMP_NO_ELIGIBLE_PROPOSALS');
    }

    #[Test]
    public function only_one_division_ppmp_may_exist_per_budget_call_and_office(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $officeId = (int) $this->proponent->office_id;

        $this->createDivisionPpmp($context['call_id'], $officeId)->assertCreated();

        $this->createDivisionPpmp($context['call_id'], $officeId)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'PPMP_VERSION_EXISTS');
    }

    #[Test]
    public function agency_ppmp_is_built_from_consolidated_division_ppmps(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $callId = $context['call_id'];
        $this->approveProposal($context['proposal_id'], $context['create']->json('data.workflow.record_version'));

        $secondProposal = $this->createProposal($this->proponent, $callId, [
            'title' => 'Second approved project',
        ])->assertCreated();
        $this->approveProposal($secondProposal->json('data.id'), $secondProposal->json('data.workflow.record_version'));

        $early = $this->createAgencyPpmp($callId)->assertCreated()->assertJsonPath('data.scope', 'agency');

        $this->consolidatePpmp($early->json('data.id'), $early->json('data.record_version'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'PPMP_NO_ELIGIBLE_PROPOSALS');

        $this->consolidateDivisionPpmp($callId);

        $this->consolidatePpmp($early->json('data.id'), $early->json('data.record_version'))
            ->assertOk()
            ->assertJsonCount(2, 'data.items');
    }

    #[Test]
    public function consolidated_ppmp_is_read_only_and_changes_only_by_revision(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $this->approveProposal($context['proposal_id'], $context['create']->json('data.workflow.record_version'));

        $ppmp = $this->createDivisionPpmp($context['call_id'], (int) $this->proponent->office_id)->assertCreated();
        $this->consolidatePpmp($ppmp->json('data.id'), $ppmp->json('data.record_version'))->assertOk();

        $this->consolidatePpmp($ppmp->json('data.id'), 2)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'PPMP_ALREADY_CONSOLIDATED');
    }

    #[Test]
    public function proponent_prepares_an_office_ppmp_with_one_line_per_expense_class(): void
    {
        $call = $this->createBudgetCall($this->budgetOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->budgetOfficer, $callId, $call->json('data.record_version'))->assertOk();

        $mixed = $this->createProposal($this->proponent, $callId, [
            'structure_type' => 'multi_item',
            'title' => 'Laboratory upgrade',
            'total_estimated_amount' => '1000000.00',
            'year_amounts' => [['fiscal_year' => 2027, 'amount' => '1000000.00']],
            'items' => [
                ['title' => 'Chemistry analyzer', 'estimated_amount' => '800000.00', 'quantity' => 1, 'unit' => 'unit', 'expense_class' => 'CO'],
                ['title' => 'Reagents', 'estimated_amount' => '200000.00', 'quantity' => 40, 'unit' => 'box', 'expense_class' => 'MOOE'],
            ],
            'details' => ['category' => 'Laboratory equipment', 'expenseClasses' => ['CO', 'MOOE'], 'expenseClass' => 'CO', 'targetQuarter' => 'Q2'],
        ])->assertCreated();
        $this->approveProposal($mixed->json('data.id'), $mixed->json('data.workflow.record_version'));

        $this->actingAs($this->proponent, 'internal');
        $ppmp = $this->postJson('/api/v1/planning/indicative-ppmp', [
            'budget_call_id' => $callId,
            'office_id' => $this->proponent->office_id,
            'scope' => 'office',
        ])->assertCreated()->assertJsonCount(2, 'data.items');

        $items = collect($ppmp->json('data.items'))->keyBy('expense_class');
        $this->assertSame('800000.00', $items['CO']['amount']);
        $this->assertSame('200000.00', $items['MOOE']['amount']);
        $this->assertSame('Q2', $items['CO']['schedule']);
        $this->assertSame('Laboratory upgrade — Capital Outlay', $items['CO']['description']);
    }
}

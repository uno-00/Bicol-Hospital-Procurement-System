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
    public function agency_ppmp_consolidates_all_approved_proposals_for_budget_call(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $callId = $context['call_id'];
        $this->approveProposal($context['proposal_id'], $context['create']->json('data.workflow.record_version'));

        $secondProposal = $this->createProposal($this->proponent, $callId, [
            'title' => 'Second approved project',
        ])->assertCreated();
        $this->approveProposal(
            $secondProposal->json('data.id'),
            $secondProposal->json('data.workflow.record_version'),
        );

        $ppmp = $this->createAgencyPpmp($callId);
        $ppmp->assertCreated()->assertJsonPath('data.scope', 'agency');

        $this->consolidatePpmp($ppmp->json('data.id'), $ppmp->json('data.record_version'))
            ->assertOk()
            ->assertJsonCount(2, 'data.items');
    }

    #[Test]
    public function reconsolidate_adds_newly_approved_proposal_without_duplicates(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $callId = $context['call_id'];
        $officeId = (int) $this->proponent->office_id;

        $this->approveProposal($context['proposal_id'], $context['create']->json('data.workflow.record_version'));

        $ppmp = $this->createDivisionPpmp($callId, $officeId)->assertCreated();
        $ppmpId = $ppmp->json('data.id');

        $this->consolidatePpmp($ppmpId, $ppmp->json('data.record_version'))->assertOk();

        $secondProposal = $this->createProposal($this->proponent, $callId, [
            'title' => 'Second approved project',
        ])->assertCreated();

        $this->approveProposal(
            $secondProposal->json('data.id'),
            $secondProposal->json('data.workflow.record_version'),
        );

        $this->consolidatePpmp($ppmpId, 2)
            ->assertOk()
            ->assertJsonCount(2, 'data.items');
    }
}

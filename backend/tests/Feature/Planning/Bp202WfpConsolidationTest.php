<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class Bp202WfpConsolidationTest extends PlanningTestCase
{
    #[Test]
    public function generate_fails_without_consolidated_agency_ppmp(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);

        $this->generateBp202Wfp($context['call_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'AGENCY_PPMP_NOT_READY');
    }

    #[Test]
    public function generate_creates_bp202_and_wfp_lines_from_agency_ppmp(): void
    {
        $context = $this->prepareAgencyConsolidatedPpmp();

        $response = $this->generateBp202Wfp($context['call_id']);
        $response->assertCreated()
            ->assertJsonPath('data.source_ppmp_version_id', $context['agency_ppmp_id'])
            ->assertJsonCount(1, 'data.bp202_lines')
            ->assertJsonCount(2, 'data.wfp_lines')
            ->assertJsonPath('data.bp202_lines.0.project_proposal_id', $context['proposal_id']);
    }

    #[Test]
    public function only_one_bp202_wfp_package_may_exist_per_budget_call(): void
    {
        $context = $this->prepareAgencyConsolidatedPpmp();

        $this->generateBp202Wfp($context['call_id'])->assertCreated();

        $this->generateBp202Wfp($context['call_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'BP202_WFP_PACKAGE_EXISTS');
    }

    #[Test]
    public function budget_call_endpoint_returns_generated_package(): void
    {
        $context = $this->prepareAgencyConsolidatedPpmp();
        $this->generateBp202Wfp($context['call_id'])->assertCreated();

        $this->actingAs($this->planningOfficer, 'internal');

        $this->getJson('/api/v1/planning/budget-calls/'.$context['call_id'].'/bp202-wfp')
            ->assertOk()
            ->assertJsonPath('data.budget_call_id', $context['call_id'])
            ->assertJsonCount(1, 'data.bp202_lines');
    }
}

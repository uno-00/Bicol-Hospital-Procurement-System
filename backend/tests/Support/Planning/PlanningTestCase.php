<?php

declare(strict_types=1);

namespace Tests\Support\Planning;

use App\Models\User;
use Database\Seeders\DocumentFoundationSeeder;
use Database\Seeders\IdentityFoundationSeeder;
use Database\Seeders\PlanningFoundationSeeder;
use Database\Seeders\PolicyFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

abstract class PlanningTestCase extends TestCase
{
    use RefreshDatabase;

    protected User $planningOfficer;

    protected User $proponent;

    protected User $divisionHead;

    protected User $planningReviewer;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(IdentityFoundationSeeder::class);
        $this->seed(PolicyFoundationSeeder::class);
        $this->seed(DocumentFoundationSeeder::class);
        $this->seed(PlanningFoundationSeeder::class);

        $this->planningOfficer = User::query()->where('email', 'planner@bpms.local')->firstOrFail();
        $this->proponent = User::query()->where('email', 'proponent@bpms.local')->firstOrFail();
        $this->divisionHead = User::query()->where('email', 'divisionhead@bpms.local')->firstOrFail();
        $this->planningReviewer = User::query()->where('email', 'planningreviewer@bpms.local')->firstOrFail();
    }

    protected function createBudgetCall(User $actor, int $fiscalYear = 2027, string $title = 'FY 2027 Budget Call'): TestResponse
    {
        $this->actingAs($actor, 'internal');

        return $this->postJson('/api/v1/planning/budget-calls', [
            'fiscal_year' => $fiscalYear,
            'title' => $title,
        ]);
    }

    protected function openBudgetCall(User $actor, string $budgetCallId, int $recordVersion): TestResponse
    {
        $this->actingAs($actor, 'internal');

        return $this->postJson(
            '/api/v1/planning/budget-calls/'.$budgetCallId.'/open',
            [],
            ['If-Match' => '"'.$recordVersion.'"'],
        );
    }

    protected function createProposal(User $actor, string $budgetCallId, array $overrides = []): TestResponse
    {
        $this->actingAs($actor, 'internal');

        return $this->postJson('/api/v1/planning/proposals', array_merge([
            'budget_call_id' => $budgetCallId,
            'structure_type' => 'single',
            'title' => 'Medical equipment upgrade',
            'objective' => 'Improve diagnostic capacity.',
            'total_estimated_amount' => '1500000.00',
            'requires_myca' => false,
            'target_implementation_year' => 2027,
            'year_amounts' => [
                ['fiscal_year' => 2027, 'amount' => '1000000.00'],
                ['fiscal_year' => 2028, 'amount' => '500000.00'],
            ],
            'sections' => [
                'hgdg' => ['summary' => 'HGDG assessment complete'],
                'market_scoping' => ['summary' => 'Market scoping complete'],
                'tor' => ['scope' => 'Terms of reference complete'],
                'wfp' => ['summary' => 'Work and financial plan complete'],
            ],
        ], $overrides));
    }

    protected function updateSection(
        User $actor,
        string $proposalId,
        string $sectionType,
        array $content,
        int $recordVersion,
    ): TestResponse {
        $this->actingAs($actor, 'internal');

        return $this->patchJson(
            '/api/v1/planning/proposals/'.$proposalId.'/sections/'.$sectionType,
            ['content' => $content],
            ['If-Match' => '"'.$recordVersion.'"'],
        );
    }

    protected function createOpenBudgetCallWithCompleteProposal(User $actor): array
    {
        $call = $this->createBudgetCall($this->planningOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->planningOfficer, $callId, $call->json('data.record_version'))->assertOk();

        $create = $this->createProposal($actor, $callId);
        $create->assertCreated();

        return [
            'call_id' => $callId,
            'proposal_id' => $create->json('data.id'),
            'create' => $create,
        ];
    }

    protected function transitionProposal(
        User $actor,
        string $proposalId,
        string $transition,
        int $workflowRecordVersion,
        ?string $reason = null,
    ): TestResponse {
        $this->actingAs($actor, 'internal');

        $payload = [];

        if ($reason !== null) {
            $payload['reason'] = $reason;
        }

        return $this->postJson(
            '/api/v1/planning/proposals/'.$proposalId.'/transitions/'.$transition,
            $payload,
            ['If-Match' => '"'.$workflowRecordVersion.'"'],
        );
    }

    protected function approveProposal(string $proposalId, int $initialWorkflowVersion): void
    {
        $this->transitionProposal($this->proponent, $proposalId, 'submit', $initialWorkflowVersion)->assertOk();
        $this->transitionProposal($this->divisionHead, $proposalId, 'endorse', 2)->assertOk();
        $this->transitionProposal($this->planningReviewer, $proposalId, 'approve', 3)->assertOk();
    }

    protected function createDivisionPpmp(string $budgetCallId, int $officeId): TestResponse
    {
        $this->actingAs($this->planningOfficer, 'internal');

        return $this->postJson('/api/v1/planning/indicative-ppmp', [
            'budget_call_id' => $budgetCallId,
            'office_id' => $officeId,
            'scope' => 'division',
        ]);
    }

    protected function createAgencyPpmp(string $budgetCallId): TestResponse
    {
        $this->actingAs($this->planningOfficer, 'internal');

        return $this->postJson('/api/v1/planning/indicative-ppmp', [
            'budget_call_id' => $budgetCallId,
            'scope' => 'agency',
        ]);
    }

    protected function consolidatePpmp(string $ppmpId, int $recordVersion): TestResponse
    {
        $this->actingAs($this->planningOfficer, 'internal');

        return $this->postJson(
            '/api/v1/planning/indicative-ppmp/'.$ppmpId.'/consolidate',
            [],
            ['If-Match' => '"'.$recordVersion.'"'],
        );
    }

    /** @return array{call_id: string, proposal_id: string, agency_ppmp_id: string} */
    protected function prepareAgencyConsolidatedPpmp(): array
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $this->approveProposal($context['proposal_id'], $context['create']->json('data.workflow.record_version'));

        $ppmp = $this->createAgencyPpmp($context['call_id'])->assertCreated();
        $this->consolidatePpmp($ppmp->json('data.id'), $ppmp->json('data.record_version'))->assertOk();

        return [
            'call_id' => $context['call_id'],
            'proposal_id' => $context['proposal_id'],
            'agency_ppmp_id' => $ppmp->json('data.id'),
        ];
    }

    protected function generateBp202Wfp(string $budgetCallId): TestResponse
    {
        $this->actingAs($this->planningOfficer, 'internal');

        return $this->postJson('/api/v1/planning/budget-calls/'.$budgetCallId.'/bp202-wfp/generate');
    }
}

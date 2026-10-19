<?php

declare(strict_types=1);

namespace Tests\Support\Planning;

use App\Domain\Planning\RankingMethodRules;
use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use App\Models\LegalRule;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserRole;
use Database\Seeders\BudgetFoundationSeeder;
use Database\Seeders\DocumentFoundationSeeder;
use Database\Seeders\IdentityFoundationSeeder;
use Database\Seeders\PlanningFoundationSeeder;
use Database\Seeders\PolicyFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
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
        $this->seed(BudgetFoundationSeeder::class);
        $this->seed(\Database\Seeders\ProcurementFoundationSeeder::class);
        $this->seed(PlanningFoundationSeeder::class);

        // Step-up is enforced by the pipeline; these tests act as already re-authenticated.
        $this->app->instance(\App\Application\Identity\StepUp\StepUpAuthProvider::class, new \Tests\Support\Identity\VerifiedStepUpAuthProvider);

        $this->planningOfficer = User::query()->where('email', 'planner@bpms.local')->firstOrFail();
        $this->proponent = User::query()->where('email', 'proponent@bpms.local')->firstOrFail();
        $this->divisionHead = User::query()->where('email', 'divisionhead@bpms.local')->firstOrFail();
        $this->planningReviewer = User::query()->where('email', 'planningreviewer@bpms.local')->firstOrFail();
        $this->hope = User::query()->where('email', 'hope@bpms.local')->firstOrFail();
        $this->bacSecretariat = User::query()->where('email', 'bacsec@bpms.local')->firstOrFail();
        $this->budgetOfficer = User::query()->where('email', 'budgetofficer@bpms.local')->firstOrFail();
    }

    protected User $budgetOfficer;

    protected User $hope;

    protected User $bacSecretariat;

    /**
     * Stand-in for BRHMC activating a ranking methodology. The rule values
     * are test inputs, not a claim about what BRHMC will decide.
     *
     * @param  array<string, mixed>  $rules
     */
    protected function activatePolicy(string $code, array $rules = [], string $legalSource = 'Test configuration'): LegalPolicyVersion
    {
        $policy = LegalPolicy::query()->firstOrCreate(
            ['code' => $code],
            ['title' => $code, 'status' => 'active'],
        );

        $next = (int) LegalPolicyVersion::query()->where('legal_policy_id', $policy->id)->max('version_number') + 1;

        $version = LegalPolicyVersion::query()->create([
            'legal_policy_id' => $policy->id,
            'version_number' => $next,
            'legal_source' => $legalSource,
            'effective_from' => '2026-01-01',
            'status' => 'active',
            'activated_by' => $this->planningOfficer->id,
            'activated_at' => now(),
            'record_version' => 1,
        ]);

        foreach ($rules as $parameter => $value) {
            LegalRule::query()->create([
                'legal_policy_version_id' => $version->id,
                'parameter' => $parameter,
                'value' => $value,
            ]);
        }

        return $version;
    }

    /** @param  array<string, mixed>  $rules */
    protected function activateRankingMethod(array $rules = []): LegalPolicyVersion
    {
        return $this->activatePolicy(RankingMethodRules::POLICY_CODE, $rules);
    }

    protected function grantPermission(User $user, string $permissionCode): void
    {
        $role = Role::query()->firstOrCreate(
            ['code' => 'test_extra_'.$user->id],
            ['name' => 'Test extra permissions', 'is_platform_admin' => false, 'status' => 'active'],
        );

        $role->permissions()->syncWithoutDetaching(
            Permission::query()->where('code', $permissionCode)->pluck('id'),
        );

        UserRole::query()->firstOrCreate(
            ['user_id' => $user->id, 'role_id' => $role->id, 'effective_from' => '2026-01-01'],
            ['effective_to' => null],
        );
    }

    /**
     * Budget Call with approved proposals, a consolidated agency PPMP and a
     * BP202 / WFP package: the state from which ranking can start.
     *
     * @return array{call_id: string, proposal_ids: list<string>, agency_ppmp_id: string}
     */
    protected function preparePlanningReadyForRanking(int $proposalCount = 2): array
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $this->approveProposal($context['proposal_id'], $context['create']->json('data.workflow.record_version'));
        $proposalIds = [$context['proposal_id']];

        for ($i = 2; $i <= $proposalCount; $i++) {
            $proposal = $this->createProposal($this->proponent, $context['call_id'], [
                'title' => 'Project '.$i,
                'total_estimated_amount' => (string) (100000 * $i).'.00',
                'year_amounts' => [['fiscal_year' => 2027, 'amount' => (string) (100000 * $i).'.00']],
            ])->assertCreated();
            $this->approveProposal($proposal->json('data.id'), $proposal->json('data.workflow.record_version'));
            $proposalIds[] = $proposal->json('data.id');
        }

        $this->consolidateDivisionPpmp($context['call_id']);
        $ppmp = $this->createAgencyPpmp($context['call_id'])->assertCreated();
        $this->consolidatePpmp($ppmp->json('data.id'), $ppmp->json('data.record_version'))->assertOk();
        $this->generateBp202Wfp($context['call_id'])->assertCreated();

        return [
            'call_id' => $context['call_id'],
            'proposal_ids' => $proposalIds,
            'agency_ppmp_id' => $ppmp->json('data.id'),
        ];
    }

    protected function createRanking(string $budgetCallId, ?User $actor = null): TestResponse
    {
        $this->actingAs($actor ?? $this->hope, 'internal');

        return $this->postJson('/api/v1/planning/budget-calls/'.$budgetCallId.'/ranking');
    }

    /** @param  list<array<string, mixed>>  $entries */
    protected function recordRanks(string $rankingId, array $entries, int $recordVersion): TestResponse
    {
        $this->actingAs($this->hope, 'internal');

        return $this->putJson(
            '/api/v1/planning/rankings/'.$rankingId.'/entries',
            ['entries' => $entries],
            ['If-Match' => '"'.$recordVersion.'"'],
        );
    }

    protected function completeRanking(string $rankingId, int $recordVersion): TestResponse
    {
        $this->actingAs($this->hope, 'internal');

        return $this->postJson(
            '/api/v1/planning/rankings/'.$rankingId.'/complete',
            [],
            ['If-Match' => '"'.$recordVersion.'"'],
        );
    }

    /** @param  list<array<string, mixed>>  $decisions */
    protected function recordSelections(string $rankingId, array $decisions, ?User $actor = null): TestResponse
    {
        $this->actingAs($actor ?? $this->hope, 'internal');

        return $this->postJson('/api/v1/planning/rankings/'.$rankingId.'/selections', ['decisions' => $decisions]);
    }

    /**
     * Ranks projects in the given order (first = rank 1) and completes the round.
     *
     * @param  list<string>  $proposalIdsInRankOrder
     */
    protected function rankAndComplete(string $budgetCallId, array $proposalIdsInRankOrder): string
    {
        $ranking = $this->createRanking($budgetCallId)->assertCreated();
        $rankingId = $ranking->json('data.id');

        $entries = [];

        foreach ($proposalIdsInRankOrder as $index => $proposalId) {
            $entries[] = ['project_proposal_id' => $proposalId, 'rank' => $index + 1];
        }

        $recorded = $this->recordRanks($rankingId, $entries, $ranking->json('data.record_version'))->assertOk();
        $this->completeRanking($rankingId, $recorded->json('data.record_version'))->assertOk();

        return $rankingId;
    }

    /**
     * Full path to a completed ranking where every project is selected.
     *
     * @return array{call_id: string, proposal_ids: list<string>, ranking_id: string}
     */
    protected function prepareSelectedProjects(int $proposalCount = 2): array
    {
        $this->activateRankingMethod();
        $context = $this->preparePlanningReadyForRanking($proposalCount);
        $rankingId = $this->rankAndComplete($context['call_id'], $context['proposal_ids']);

        $this->recordSelections($rankingId, array_map(
            static fn (string $id): array => ['project_proposal_id' => $id, 'decision' => 'selected'],
            $context['proposal_ids'],
        ))->assertOk();

        return [...$context, 'ranking_id' => $rankingId];
    }

    protected function generateIndicativeApp(string $budgetCallId, ?User $actor = null): TestResponse
    {
        $this->actingAs($actor ?? $this->bacSecretariat, 'internal');

        return $this->postJson('/api/v1/planning/budget-calls/'.$budgetCallId.'/indicative-app');
    }

    protected function transitionApp(
        User $actor,
        string $appId,
        string $transition,
        int $workflowRecordVersion,
        array $payload = [],
    ): TestResponse {
        $this->actingAs($actor, 'internal');

        return $this->postJson(
            '/api/v1/planning/indicative-app/'.$appId.'/transitions/'.$transition,
            $payload,
            ['If-Match' => '"'.$workflowRecordVersion.'"'],
        );
    }

    /**
     * Generates, submits, approves (EPA confirmed by override) and locks.
     *
     * @return array{call_id: string, proposal_ids: list<string>, ranking_id: string, app_id: string}
     */
    protected function prepareLockedApp(int $proposalCount = 2): array
    {
        $context = $this->prepareSelectedProjects($proposalCount);
        $this->activatePolicy('planning.epa');
        $this->grantPermission($this->hope, 'workflow.gate.override');

        $app = $this->generateIndicativeApp($context['call_id'])->assertCreated();
        $appId = $app->json('data.id');

        $this->lockGeneratedApp($appId, $app->json('data.workflow.record_version'));

        return [...$context, 'app_id' => $appId];
    }

    protected function lockGeneratedApp(string $appId, int $workflowVersion): void
    {
        $this->transitionApp($this->bacSecretariat, $appId, 'submit', $workflowVersion)->assertOk();
        $this->transitionApp($this->budgetOfficer, $appId, 'review', $workflowVersion + 1)->assertOk();
        $this->transitionApp($this->hope, $appId, 'approve', $workflowVersion + 2, [
            'override_reason' => 'EPA compliance confirmed by HoPE.',
        ])->assertOk();
        $this->transitionApp($this->bacSecretariat, $appId, 'lock', $workflowVersion + 3)->assertOk();
    }

    protected function createBudgetCall(User $actor, int $fiscalYear = 2027, string $title = 'FY 2027 Budget Call'): TestResponse
    {
        $this->actingAs($actor, 'internal');

        return $this->postJson('/api/v1/planning/budget-calls', [
            'fiscal_year' => $fiscalYear,
            'title' => $title,
        ]);
    }

    /** Attaches the required memorandum (BRHMC answer C4), then opens the call. */
    protected function openBudgetCall(User $actor, string $budgetCallId, int $recordVersion): TestResponse
    {
        $memo = $this->attachMemorandum($actor, $budgetCallId, $recordVersion);

        if ($memo->status() !== 201) {
            return $memo;
        }

        $this->actingAs($actor, 'internal');

        return $this->postJson(
            '/api/v1/planning/budget-calls/'.$budgetCallId.'/open',
            [],
            ['If-Match' => '"'.$memo->json('data.record_version').'"'],
        );
    }

    protected function attachMemorandum(User $actor, string $budgetCallId, int $recordVersion): TestResponse
    {
        $this->actingAs($actor, 'internal');

        return $this->withHeaders(['Accept' => 'application/json', 'If-Match' => '"'.$recordVersion.'"'])
            ->post('/api/v1/planning/budget-calls/'.$budgetCallId.'/memorandum', [
                'file' => $this->pdfFile('budget-call-memorandum.pdf'),
            ]);
    }

    protected function pdfFile(string $name): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF");
    }

    protected function recordDbmSubmission(string $packageId, int $recordVersion, array $overrides = [], bool $withEvidence = true): TestResponse
    {
        $this->actingAs($this->budgetOfficer, 'internal');

        $data = array_merge([
            'external_reference' => 'DBM-REF-001',
            'submitted_on' => now()->format('Y-m-d'),
        ], $overrides);

        if ($withEvidence) {
            $data['evidence'] = $this->pdfFile('dbm-acknowledgement.pdf');
        }

        return $this->withHeaders(['Accept' => 'application/json', 'If-Match' => '"'.$recordVersion.'"'])
            ->post('/api/v1/planning/dbm-packages/'.$packageId.'/external-submission', $data);
    }

    protected function prepareDbmPackage(string $appId): TestResponse
    {
        $this->actingAs($this->budgetOfficer, 'internal');

        return $this->postJson('/api/v1/planning/indicative-app/'.$appId.'/dbm-package');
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
        $call = $this->createBudgetCall($this->budgetOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->budgetOfficer, $callId, $call->json('data.record_version'))->assertOk();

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
        $this->transitionProposal($this->budgetOfficer, $proposalId, 'approve', 3)->assertOk();
    }

    protected function createDivisionPpmp(string $budgetCallId, int $officeId): TestResponse
    {
        $this->actingAs($this->bacSecretariat, 'internal');

        return $this->postJson('/api/v1/planning/indicative-ppmp', [
            'budget_call_id' => $budgetCallId,
            'office_id' => $officeId,
            'scope' => 'division',
        ]);
    }

    /** Consolidates the division PPMP of the proponent's division (the agency PPMP is built from these). */
    protected function consolidateDivisionPpmp(string $budgetCallId): string
    {
        $ppmp = $this->createDivisionPpmp($budgetCallId, (int) $this->proponent->office_id)->assertCreated();
        $this->consolidatePpmp($ppmp->json('data.id'), $ppmp->json('data.record_version'))->assertOk();

        return $ppmp->json('data.id');
    }

    protected function createAgencyPpmp(string $budgetCallId): TestResponse
    {
        $this->actingAs($this->bacSecretariat, 'internal');

        return $this->postJson('/api/v1/planning/indicative-ppmp', [
            'budget_call_id' => $budgetCallId,
            'scope' => 'agency',
        ]);
    }

    protected function consolidatePpmp(string $ppmpId, int $recordVersion): TestResponse
    {
        $this->actingAs($this->bacSecretariat, 'internal');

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

        $this->consolidateDivisionPpmp($context['call_id']);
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
        $this->actingAs($this->budgetOfficer, 'internal');

        return $this->postJson('/api/v1/planning/budget-calls/'.$budgetCallId.'/bp202-wfp/generate');
    }
}

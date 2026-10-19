<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use App\Models\Office;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class PlanningWorkspaceTest extends PlanningTestCase
{
    #[Test]
    public function workspace_returns_every_phase_1_record_in_the_screen_shape(): void
    {
        $context = $this->prepareLockedApp();
        $packageId = $this->prepareDbmPackage($context['app_id'])->assertCreated()->json('data.id');
        $this->recordDbmSubmission($packageId, 1, ['channel' => 'Hand-delivered', 'received_by' => 'DBM records officer'])->assertOk();

        $this->actingAs($this->budgetOfficer, 'internal');
        $workspace = $this->getJson('/api/v1/planning/workspace')->assertOk();

        $collections = $workspace->json('data.collections');

        $this->assertCount(1, $collections['budgetCalls']);
        $this->assertSame('BC-2027', $collections['budgetCalls'][0]['number']);
        $this->assertSame('Budget Call memorandum', $collections['budgetCalls'][0]['documents'][0]['kind']);
        $this->assertNotEmpty($collections['budgetCalls'][0]['history']);

        $this->assertCount(2, $collections['proposals']);
        $proposal = $collections['proposals'][0];
        $this->assertSame('approved', $proposal['status']);
        $this->assertSame('MED-SVC', $proposal['officeId']);
        $this->assertSame('proponent@bpms.local', $proposal['proponentId']);
        $this->assertArrayHasKey('marketScoping', $proposal['sections']);
        $this->assertNotNull($proposal['approvedAt']);

        $scopes = collect($collections['indicativePpmps'])->pluck('scope')->sort()->values()->all();
        $this->assertSame(['agency', 'division'], $scopes);

        $this->assertCount(1, $collections['bp202Packages']);
        $this->assertSame('generated', $collections['bp202Packages'][0]['status']);
        $this->assertCount(2, $collections['bp202Packages'][0]['wfpLines']);

        $this->assertSame('selection_recorded', $collections['rankingRounds'][0]['status']);
        $this->assertSame(1, $collections['rankingRounds'][0]['entries'][0]['rank']);

        $app = $collections['indicativeApps'][0];
        $this->assertSame('locked', $app['status']);
        $this->assertSame('IAPP-2027', $app['number']);
        $this->assertSame('For BAC recommendation', $app['items'][0]['modeLabel']);
        $this->assertSame('Head of Procuring Entity', $app['approvedByName']);
        $this->assertSame('Budget Officer', $app['reviewedByName']);

        $dbm = $collections['dbmPackages'][0];
        $this->assertSame('submission_recorded', $dbm['status']);
        $this->assertSame('Hand-delivered', $dbm['submission']['channel']);
        $this->assertSame('dbm-acknowledgement.pdf', $dbm['documents'][0]['name']);

        $this->assertContains('planning.app.review', $workspace->json('data.user.permissions'));
    }

    #[Test]
    public function an_office_scoped_user_sees_only_their_own_office_proposals(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);

        $other = Office::query()->create([
            'parent_id' => Office::query()->where('code', 'BRHMC')->value('id'),
            'code' => 'NURSING',
            'name' => 'Nursing Division',
            'type' => 'division',
            'status' => 'active',
        ]);

        $outsider = User::query()->create([
            'name' => 'Nurse Proponent',
            'email' => 'nurse@bpms.local',
            'password' => 'password',
            'office_id' => $other->id,
            'auth_status' => 'active',
        ]);

        UserRole::query()->create([
            'user_id' => $outsider->id,
            'role_id' => Role::query()->where('code', 'end_user')->firstOrFail()->id,
            'effective_from' => '2026-01-01',
        ]);

        UserOfficeScope::query()->create([
            'user_id' => $outsider->id,
            'scope_type' => 'own_office',
            'office_id' => $other->id,
            'effective_from' => '2026-01-01',
        ]);

        $this->actingAs($outsider, 'internal');
        $this->getJson('/api/v1/planning/workspace')
            ->assertOk()
            ->assertJsonCount(0, 'data.collections.proposals')
            ->assertJsonCount(1, 'data.collections.budgetCalls');

        $this->actingAs($this->proponent, 'internal');
        $this->getJson('/api/v1/planning/workspace')
            ->assertOk()
            ->assertJsonCount(1, 'data.collections.proposals')
            ->assertJsonPath('data.collections.proposals.0.id', $context['proposal_id']);
    }
}

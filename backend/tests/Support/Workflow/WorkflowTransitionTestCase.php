<?php

declare(strict_types=1);

namespace Tests\Support\Workflow;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use App\Domain\Identity\OfficeScopeType;
use Database\Seeders\IdentityFoundationSeeder;
use Database\Seeders\WorkflowFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

abstract class WorkflowTransitionTestCase extends TestCase
{
    use RefreshDatabase;

    protected User $submitter;

    protected User $approver;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(IdentityFoundationSeeder::class);
        $this->seed(WorkflowFoundationSeeder::class);

        $this->submitter = User::query()->where('email', 'planner@bpms.local')->firstOrFail();

        $submitterRole = Role::query()->updateOrCreate(
            ['code' => 'probe_submitter'],
            ['name' => 'Probe Submitter', 'is_platform_admin' => false, 'status' => 'active'],
        );

        $submitterRole->permissions()->sync(
            Permission::query()->whereIn('code', [
                'workflow.probe.create',
                'workflow.probe.view',
                'workflow.probe.submit',
                'workflow.probe.reject',
            ])->pluck('id'),
        );

        UserRole::query()->updateOrCreate(
            ['user_id' => $this->submitter->id, 'role_id' => $submitterRole->id, 'effective_from' => '2026-01-01'],
            ['effective_to' => null],
        );

        UserOfficeScope::query()->updateOrCreate(
            [
                'user_id' => $this->submitter->id,
                'scope_type' => OfficeScopeType::AgencyWide->value,
                'effective_from' => '2026-01-01',
            ],
            ['office_id' => null, 'effective_to' => null],
        );

        $this->approver = User::factory()->create([
            'email' => 'approver@bpms.local',
            'office_id' => $this->submitter->office_id,
        ]);

        $approverRole = Role::query()->updateOrCreate(
            ['code' => 'probe_approver'],
            ['name' => 'Probe Approver', 'is_platform_admin' => false, 'status' => 'active'],
        );

        $approverRole->permissions()->sync(
            Permission::query()->whereIn('code', [
                'workflow.probe.view',
                'workflow.probe.approve',
                'workflow.gate.override',
            ])->pluck('id'),
        );

        UserRole::query()->create([
            'user_id' => $this->approver->id,
            'role_id' => $approverRole->id,
            'effective_from' => '2026-01-01',
        ]);

        UserOfficeScope::query()->create([
            'user_id' => $this->approver->id,
            'scope_type' => OfficeScopeType::AgencyWide,
            'effective_from' => '2026-01-01',
        ]);
    }

    protected function createProbe(User $actor, string $title = 'Probe item'): TestResponse
    {
        $this->actingAs($actor, 'internal');

        return $this->postJson('/api/v1/platform/workflow/probes', ['title' => $title]);
    }

    protected function transitionProbe(
        User $actor,
        string $probeId,
        string $transition,
        int $recordVersion,
        ?string $overrideReason = null,
    ): TestResponse {
        $this->actingAs($actor, 'internal');

        $payload = [];

        if ($overrideReason !== null) {
            $payload['override_reason'] = $overrideReason;
        }

        return $this->postJson(
            '/api/v1/platform/workflow/probes/'.$probeId.'/transitions/'.$transition,
            $payload,
            ['If-Match' => '"'.$recordVersion.'"'],
        );
    }
}

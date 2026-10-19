<?php

declare(strict_types=1);

namespace Tests\Feature\Workflow;

use App\Models\AuditEvent;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserRole;
use App\Models\WorkflowAssignment;
use App\Models\WorkflowTransitionHistory;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Workflow\WorkflowTransitionTestCase;

final class WorkflowFoundationTest extends WorkflowTransitionTestCase
{
    #[Test]
    public function happy_path_transition_updates_state_records_history_and_audit(): void
    {
        $create = $this->createProbe($this->submitter, 'Happy path probe');
        $create->assertCreated();

        $probeId = $create->json('data.id');
        $version = $create->json('data.workflow.record_version');

        $submit = $this->transitionProbe($this->submitter, $probeId, 'submit', $version);
        $submit->assertOk()
            ->assertJsonPath('data.workflow.current_state', 'submitted');

        $this->assertDatabaseHas('workflow_transitions', [
            'transition_code' => 'submit',
            'from_state' => 'draft',
            'to_state' => 'submitted',
        ]);

        $this->assertDatabaseHas('workflow_assignments', [
            'assignee_type' => 'role',
            'assignee_id' => 'platform_reviewer',
        ]);

        $this->assertTrue(
            AuditEvent::query()->where('action', 'workflow.transition.executed')->exists(),
        );
    }

    #[Test]
    public function authorization_bypass_is_rejected(): void
    {
        $create = $this->createProbe($this->submitter);
        $probeId = $create->json('data.id');
        $version = $create->json('data.workflow.record_version');

        $this->transitionProbe($this->submitter, $probeId, 'submit', $version)->assertOk();

        $this->actingAs($this->submitter, 'internal');

        $this->postJson(
            '/api/v1/platform/workflow/probes/'.$probeId.'/transitions/approve',
            [],
            ['If-Match' => '"2"'],
        )->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');
    }

    #[Test]
    public function gate_failure_blocks_transition(): void
    {
        $create = $this->createProbe($this->submitter);
        $probeId = $create->json('data.id');
        $version = $create->json('data.workflow.record_version');

        $response = $this->transitionProbe($this->submitter, $probeId, 'submit_blocked', $version);

        $response->assertUnprocessable()
            ->assertJsonPath('error.code', 'GATE_BLOCKED');

        $this->assertSame(0, WorkflowTransitionHistory::query()->count());
    }

    #[Test]
    public function segregation_of_duties_blocks_submitter_from_approval(): void
    {
        $create = $this->createProbe($this->submitter);
        $probeId = $create->json('data.id');
        $version = $create->json('data.workflow.record_version');

        $this->transitionProbe($this->submitter, $probeId, 'submit', $version)->assertOk();

        $submitterRole = Role::query()->where('code', 'probe_submitter')->firstOrFail();
        $submitterRole->permissions()->syncWithoutDetaching([
            Permission::query()->where('code', 'workflow.probe.approve')->value('id'),
            Permission::query()->where('code', 'workflow.gate.override')->value('id'),
        ]);

        $this->transitionProbe($this->submitter, $probeId, 'approve', 2, 'Should not allow')
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'SEGREGATION_OF_DUTIES');
    }

    #[Test]
    public function authorized_override_allows_approval_with_reason(): void
    {
        $this->app->instance(\App\Application\Identity\StepUp\StepUpAuthProvider::class, new \Tests\Support\Identity\VerifiedStepUpAuthProvider);
        $create = $this->createProbe($this->submitter);
        $probeId = $create->json('data.id');

        $this->transitionProbe($this->submitter, $probeId, 'submit', $create->json('data.workflow.record_version'))
            ->assertOk();

        $this->transitionProbe($this->approver, $probeId, 'approve', 2, 'Reviewed and approved in probe test.')
            ->assertOk()
            ->assertJsonPath('data.workflow.current_state', 'approved');

        $this->assertDatabaseHas('gate_overrides', [
            'overridden_by' => $this->approver->id,
        ]);
    }

    #[Test]
    public function show_returns_permitted_actions_for_the_current_user(): void
    {
        $create = $this->createProbe($this->submitter);
        $probeId = $create->json('data.id');

        $this->actingAs($this->submitter, 'internal');

        $this->getJson('/api/v1/platform/workflow/probes/'.$probeId)
            ->assertOk()
            ->assertJsonPath('data.workflow.permitted_actions.0.code', 'submit')
            ->assertJsonPath('data.workflow.permitted_actions.0.permitted', true);
    }

    #[Test]
    public function an_override_needs_step_up_re_authentication(): void
    {
        $create = $this->createProbe($this->submitter);
        $probeId = $create->json('data.id');
        $this->transitionProbe($this->submitter, $probeId, 'submit', $create->json('data.workflow.record_version'))->assertOk();

        $this->transitionProbe($this->approver, $probeId, 'approve', 2, 'Reviewed.')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'STEP_UP_UNAVAILABLE');

        $this->assertDatabaseMissing('gate_overrides', ['reason' => 'Reviewed.']);
    }
}

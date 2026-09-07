<?php

declare(strict_types=1);

namespace Tests\Feature\Notification;

use App\Application\Notification\DeadlineReminderDispatcher;
use App\Domain\Identity\OfficeScopeType;
use App\Models\NotificationDelivery;
use App\Models\NotificationRecord;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use Carbon\CarbonImmutable;
use Database\Seeders\NotificationFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Workflow\WorkflowTransitionTestCase;

final class NotificationFoundationTest extends WorkflowTransitionTestCase
{
    use RefreshDatabase;

    private User $reviewer;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(NotificationFoundationSeeder::class);

        $this->reviewer = User::factory()->create([
            'email' => 'reviewer@bpms.local',
            'office_id' => $this->submitter->office_id,
        ]);

        $reviewerRole = Role::query()->where('code', 'platform_reviewer')->firstOrFail();
        UserRole::query()->create([
            'user_id' => $this->reviewer->id,
            'role_id' => $reviewerRole->id,
            'effective_from' => '2026-01-01',
        ]);

        UserOfficeScope::query()->create([
            'user_id' => $this->reviewer->id,
            'scope_type' => OfficeScopeType::AgencyWide,
            'effective_from' => '2026-01-01',
        ]);
    }

    #[Test]
    public function workflow_submit_dispatches_in_app_notification_after_commit(): void
    {
        $create = $this->createProbe($this->submitter);
        $probeId = $create->json('data.id');
        $version = $create->json('data.workflow.record_version');

        $this->transitionProbe($this->submitter, $probeId, 'submit', $version)->assertOk();

        $this->assertTrue(
            NotificationRecord::query()
                ->where('recipient_id', $this->reviewer->id)
                ->where('event_type', 'workflow.platform.probe.submit')
                ->exists(),
        );
    }

    #[Test]
    public function workflow_submit_queues_email_delivery(): void
    {
        $create = $this->createProbe($this->submitter);
        $probeId = $create->json('data.id');
        $version = $create->json('data.workflow.record_version');

        $this->transitionProbe($this->submitter, $probeId, 'submit', $version)->assertOk();

        $this->assertTrue(
            NotificationDelivery::query()
                ->where('channel', 'email')
                ->where('status', 'sent')
                ->exists(),
        );
    }

    #[Test]
    public function user_can_list_and_mark_notifications_read(): void
    {
        NotificationRecord::query()->create([
            'id' => '01JTESTNOTIFICATION0000000001',
            'event_type' => 'platform.test',
            'recipient_type' => 'internal_user',
            'recipient_id' => $this->reviewer->id,
            'title' => 'Test notification',
            'body' => 'Body text',
            'status' => 'unread',
            'created_at' => now(),
        ]);

        $this->actingAs($this->reviewer, 'internal');

        $role = Role::query()->updateOrCreate(
            ['code' => 'notification_reader'],
            ['name' => 'Notification Reader', 'is_platform_admin' => false, 'status' => 'active'],
        );
        $role->permissions()->sync(
            Permission::query()->where('code', 'notification.own.view')->pluck('id'),
        );
        UserRole::query()->create([
            'user_id' => $this->reviewer->id,
            'role_id' => $role->id,
            'effective_from' => '2026-01-01',
        ]);

        $this->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $notificationId = NotificationRecord::query()->value('id');

        $this->patchJson('/api/v1/notifications/'.$notificationId.'/read')
            ->assertOk()
            ->assertJsonPath('data.status', 'read');
    }

    #[Test]
    public function deadline_reminder_command_dispatches_at_configured_offset(): void
    {
        $admin = User::query()->where('email', 'admin@bpms.local')->firstOrFail();
        $adminRole = Role::query()->where('code', 'platform_administrator')->firstOrFail();
        $adminRole->permissions()->syncWithoutDetaching(
            Permission::query()->where('code', 'notification.probe.create')->pluck('id'),
        );

        $this->actingAs($admin, 'internal');

        $this->postJson('/api/v1/platform/notifications/deadline-probes', [
            'title' => 'Probe deadline',
            'due_at' => '2026-09-10',
            'assigned_to' => $this->reviewer->id,
        ])->assertCreated();

        $count = app(DeadlineReminderDispatcher::class)->dispatchDueReminders(
            CarbonImmutable::parse('2026-09-07'),
        );

        $this->assertSame(1, $count);

        $this->assertTrue(
            NotificationRecord::query()
                ->where('recipient_id', $this->reviewer->id)
                ->where('event_type', 'deadline.platform_deadline_probe.approaching')
                ->exists(),
        );
    }
}

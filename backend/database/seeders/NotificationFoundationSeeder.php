<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\DeadlineReminderRule;
use App\Models\NotificationEventMapping;
use App\Models\NotificationTemplate;
use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

final class NotificationFoundationSeeder extends Seeder
{
    public function run(): void
    {
        foreach ([
            ['code' => 'notification.probe.create', 'name' => 'Create platform notification probe records'],
            ['code' => 'notification.probe.view', 'name' => 'View platform notification probe records'],
        ] as $permission) {
            Permission::query()->updateOrCreate(
                ['code' => $permission['code']],
                ['name' => $permission['name']],
            );
        }

        $workflowSubmitted = NotificationTemplate::query()->updateOrCreate(
            ['code' => 'workflow.platform.probe.submit'],
            [
                'name' => 'Workflow Probe Submitted',
                'subject_template' => 'Review required: {{entity_id}}',
                'body_template' => '{{actor_name}} submitted {{entity_type}} {{entity_id}} for review ({{from_state}} → {{to_state}}).',
                'status' => 'active',
            ],
        );

        NotificationEventMapping::query()->updateOrCreate(
            ['event_type' => 'workflow.platform.probe.submit'],
            [
                'notification_template_id' => $workflowSubmitted->id,
                'channels' => ['in_app', 'email'],
                'recipient_rule' => 'role:platform_reviewer',
                'enabled' => true,
            ],
        );

        $deadlineTemplate = NotificationTemplate::query()->updateOrCreate(
            ['code' => 'deadline.platform_deadline_probe'],
            [
                'name' => 'Deadline Approaching',
                'subject_template' => 'Deadline in {{offset_days}} day(s): {{title}}',
                'body_template' => '{{title}} is due on {{due_at}}. This reminder was sent {{offset_days}} day(s) before the deadline.',
                'status' => 'active',
            ],
        );

        DeadlineReminderRule::query()->updateOrCreate(
            ['entity_type' => 'platform_deadline_probe'],
            [
                'offset_days' => [7, 3, 1],
                'notification_template_id' => $deadlineTemplate->id,
                'event_type' => 'deadline.platform_deadline_probe.approaching',
                'enabled' => true,
            ],
        );

        $platformRole = Role::query()->where('code', 'platform_administrator')->first();

        if ($platformRole !== null) {
            $platformRole->permissions()->syncWithoutDetaching(
                Permission::query()->whereIn('code', [
                    'notification.probe.create',
                    'notification.probe.view',
                    'notification.own.view',
                    'notification.delivery.view',
                    'notification.template.manage',
                ])->pluck('id'),
            );
        }

        Role::query()->updateOrCreate(
            ['code' => 'platform_reviewer'],
            ['name' => 'Platform Reviewer', 'is_platform_admin' => false, 'status' => 'active'],
        );
    }
}

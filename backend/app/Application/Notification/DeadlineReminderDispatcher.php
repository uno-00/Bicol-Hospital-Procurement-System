<?php

declare(strict_types=1);

namespace App\Application\Notification;

use App\Models\DeadlineReminderFiring;
use App\Models\DeadlineReminderRule;
use App\Models\PlatformDeadlineProbe;
use App\Support\Clock;
use Carbon\CarbonImmutable;

final class DeadlineReminderDispatcher
{
    public function __construct(
        private readonly NotificationDispatcher $notifications,
        private readonly Clock $clock,
    ) {}

    public function dispatchDueReminders(?CarbonImmutable $asOf = null): int
    {
        $asOf ??= CarbonImmutable::instance($this->clock->now());
        $asOfDate = $asOf->startOfDay();
        $count = 0;

        $rules = DeadlineReminderRule::query()->with('template')->where('enabled', true)->get();

        foreach ($rules as $rule) {
            $probes = PlatformDeadlineProbe::query()
                ->where('due_at', '>=', $asOfDate)
                ->get();

            foreach ($probes as $probe) {
                $dueDate = CarbonImmutable::instance($probe->due_at)->startOfDay();

                foreach ($rule->offset_days as $offset) {
                    $offset = (int) $offset;
                    $reminderDate = $dueDate->subDays($offset);

                    if ($reminderDate->toDateString() !== $asOfDate->toDateString()) {
                        continue;
                    }

                    if (DeadlineReminderFiring::query()
                        ->where('platform_deadline_probe_id', $probe->id)
                        ->where('offset_days', $offset)
                        ->exists()) {
                        continue;
                    }

                    if ($probe->assigned_to === null) {
                        continue;
                    }

                    $assignee = \App\Models\User::query()->find($probe->assigned_to);

                    if ($assignee === null) {
                        continue;
                    }

                    $variables = [
                        'title' => $probe->title,
                        'due_at' => $dueDate->format('Y-m-d'),
                        'offset_days' => (string) $offset,
                    ];

                    $notification = $this->notifications->dispatchDirect(
                        template: $rule->template,
                        channels: ['in_app', 'email'],
                        recipient: $assignee,
                        eventType: $rule->event_type,
                        variables: $variables,
                        entityType: 'platform_deadline_probe',
                        entityId: $probe->id,
                        officeId: $probe->office_id,
                        actionPath: '/platform/notifications/deadline-probes/'.$probe->id,
                    );

                    DeadlineReminderFiring::query()->create([
                        'platform_deadline_probe_id' => $probe->id,
                        'offset_days' => $offset,
                        'fired_at' => $this->clock->now(),
                        'notification_id' => $notification->id,
                    ]);

                    $count++;
                }
            }
        }

        return $count;
    }
}

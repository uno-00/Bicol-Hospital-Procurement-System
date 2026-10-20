<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Application\Notification\DeadlineReminderDispatcher;
use Illuminate\Console\Command;

final class DispatchDeadlineRemindersCommand extends Command
{
    protected $signature = 'notifications:dispatch-deadline-reminders';

    protected $description = 'Dispatch configured deadline reminder notifications.';

    public function handle(DeadlineReminderDispatcher $dispatcher, \App\Application\Notification\ReminderService $reminders): int
    {
        $count = $dispatcher->dispatchDueReminders() + $reminders->dispatchDue();

        $this->info("Dispatched {$count} deadline reminder notification(s).");

        return self::SUCCESS;
    }
}

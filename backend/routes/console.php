<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Reminders before procurement dates, document expiry, MYCA validity and milestones (FR-NOT-004/005).
\Illuminate\Support\Facades\Schedule::command('notifications:dispatch-deadline-reminders')->dailyAt('07:00')->timezone('Asia/Manila');

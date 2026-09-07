<?php

namespace App\Providers;

use App\Application\Identity\StepUp\NullStepUpAuthProvider;
use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Support\Clock;
use App\Support\SystemClock;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(Clock::class, SystemClock::class);
        $this->app->singleton(StepUpAuthProvider::class, NullStepUpAuthProvider::class);
    }

    public function boot(): void
    {
        //
    }
}

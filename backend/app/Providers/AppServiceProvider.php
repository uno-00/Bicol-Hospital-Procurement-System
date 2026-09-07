<?php

namespace App\Providers;

use App\Application\Identity\StepUp\NullStepUpAuthProvider;
use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Domain\Workflow\Gates\GateRegistry;
use App\Infrastructure\Workflow\Gates\AllowGate;
use App\Infrastructure\Workflow\Gates\BlockGate;
use App\Infrastructure\Workflow\Gates\OverrideRequiredGate;
use App\Support\Clock;
use App\Support\SystemClock;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(Clock::class, SystemClock::class);
        $this->app->singleton(StepUpAuthProvider::class, NullStepUpAuthProvider::class);

        $this->app->singleton(function (): GateRegistry {
            $registry = new GateRegistry;
            $registry->register(new AllowGate);
            $registry->register(new BlockGate);
            $registry->register(new OverrideRequiredGate);

            return $registry;
        });
    }

    public function boot(): void
    {
        //
    }
}

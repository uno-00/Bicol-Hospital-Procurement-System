<?php

declare(strict_types=1);

namespace App\Application\Identity\StepUp;

use Illuminate\Http\Request;

/**
 * Default provider while BRHMC identity infrastructure is undecided (ADR-013).
 */
final class NullStepUpAuthProvider implements StepUpAuthProvider
{
    public function isEnabled(): bool
    {
        return false;
    }

    public function isVerified(Request $request): bool
    {
        return false;
    }
}

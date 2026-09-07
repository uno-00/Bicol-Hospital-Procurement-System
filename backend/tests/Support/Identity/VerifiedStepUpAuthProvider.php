<?php

declare(strict_types=1);

namespace Tests\Support\Identity;

use App\Application\Identity\StepUp\StepUpAuthProvider;
use Illuminate\Http\Request;

final class VerifiedStepUpAuthProvider implements StepUpAuthProvider
{
    public function isEnabled(): bool
    {
        return true;
    }

    public function isVerified(Request $request): bool
    {
        return true;
    }
}

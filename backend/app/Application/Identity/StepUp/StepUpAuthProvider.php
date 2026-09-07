<?php

declare(strict_types=1);

namespace App\Application\Identity\StepUp;

use Illuminate\Http\Request;

interface StepUpAuthProvider
{
    public function isEnabled(): bool;

    public function isVerified(Request $request): bool;
}

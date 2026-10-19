<?php

declare(strict_types=1);

namespace App\Application\Identity\StepUp;

use App\Models\Permission;
use App\Support\Api\Exceptions\ForbiddenApiException;
use Illuminate\Http\Request;

/** docs/10 §3: high-risk permissions need step-up re-authentication at the moment of acting. */
final class StepUpGuard
{
    public function __construct(private readonly StepUpAuthProvider $provider) {}

    public function assertFor(string $permissionCode, ?Request $request = null): void
    {
        if (! Permission::query()->where('code', $permissionCode)->where('requires_step_up', true)->exists()) {
            return;
        }

        if (! $this->provider->isEnabled()) {
            throw new ForbiddenApiException('STEP_UP_UNAVAILABLE', 'Step-up authentication is not configured for this environment.');
        }

        if (! $this->provider->isVerified($request ?? request())) {
            throw new ForbiddenApiException('STEP_UP_REQUIRED', 'Confirm your identity again to continue.');
        }
    }
}

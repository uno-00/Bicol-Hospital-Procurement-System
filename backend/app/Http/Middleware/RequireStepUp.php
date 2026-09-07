<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Models\Permission;
use App\Support\Api\Exceptions\ForbiddenApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class RequireStepUp
{
    public function __construct(private readonly StepUpAuthProvider $stepUpAuthProvider) {}

    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $permissionModel = Permission::query()->where('code', $permission)->first();

        if ($permissionModel === null || ! $permissionModel->requires_step_up) {
            return $next($request);
        }

        if (! $this->stepUpAuthProvider->isEnabled()) {
            throw new ForbiddenApiException(
                'STEP_UP_UNAVAILABLE',
                'Step-up authentication is not configured for this environment.',
            );
        }

        if (! $this->stepUpAuthProvider->isVerified($request)) {
            throw new ForbiddenApiException(
                'STEP_UP_REQUIRED',
                'Step-up authentication is required for this action.',
            );
        }

        return $next($request);
    }
}

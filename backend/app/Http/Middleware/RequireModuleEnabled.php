<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Application\Identity\ModuleGateChecker;
use App\Support\Api\Exceptions\ForbiddenApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class RequireModuleEnabled
{
    public function __construct(private readonly ModuleGateChecker $moduleGateChecker) {}

    public function handle(Request $request, Closure $next, string $module): Response
    {
        if (! $this->moduleGateChecker->isEnabled($module)) {
            throw new ForbiddenApiException('MODULE_DISABLED', 'This module is currently disabled.');
        }

        return $next($request);
    }
}

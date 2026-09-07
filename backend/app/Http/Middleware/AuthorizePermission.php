<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Application\Identity\AuthorizationPipeline;
use App\Models\User;
use App\Support\Api\Exceptions\ForbiddenApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class AuthorizePermission
{
    public function __construct(private readonly AuthorizationPipeline $authorization) {}

    public function handle(Request $request, Closure $next, string $permission, ?string $module = null): Response
    {
        $user = $request->user();

        if (! $user instanceof User) {
            throw new ForbiddenApiException('INTERNAL_GUARD_REQUIRED', 'Internal staff authentication is required.');
        }

        $officeId = $request->attributes->get('scoped_office_id');

        if (! is_int($officeId) && $request->query('scope_office_id') !== null) {
            $officeId = (int) $request->query('scope_office_id');
        }

        $recordOfficeId = is_int($officeId) ? $officeId : null;

        $this->authorization->authorize(
            user: $user,
            permissionCode: $permission,
            recordOfficeId: $recordOfficeId,
            moduleCode: $module,
        );

        return $next($request);
    }
}

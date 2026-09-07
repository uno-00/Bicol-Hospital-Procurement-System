<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Models\Permission;
use App\Models\User;
use App\Support\Api\Exceptions\ForbiddenApiException;

final class AuthorizationPipeline
{
    public function __construct(
        private readonly PermissionResolver $permissionResolver,
        private readonly OfficeScopeChecker $officeScopeChecker,
        private readonly ModuleGateChecker $moduleGateChecker,
    ) {}

    public function authorize(
        User $user,
        string $permissionCode,
        ?int $recordOfficeId = null,
        ?string $moduleCode = null,
    ): void {
        $permission = Permission::query()->where('code', $permissionCode)->first();

        if ($permission === null) {
            throw new ForbiddenApiException('PERMISSION_UNKNOWN', 'The requested permission is not registered.');
        }

        if (! $this->permissionResolver->hasPermission($user, $permissionCode)) {
            throw new ForbiddenApiException('PERMISSION_DENIED', 'You do not have permission to perform this action.');
        }

        if ($permission->forbidden_for_platform_admin && $this->permissionResolver->isPlatformAdministrator($user)) {
            throw new ForbiddenApiException(
                'PLATFORM_ADMIN_RESTRICTED',
                'Platform administrators cannot perform this procurement action.',
            );
        }

        if ($recordOfficeId !== null && ! $this->officeScopeChecker->allows($user, $recordOfficeId)) {
            throw new ForbiddenApiException('SCOPE_DENIED', 'You are not authorized to access records in this office.');
        }

        if ($moduleCode !== null && ! $this->moduleGateChecker->isEnabled($moduleCode)) {
            throw new ForbiddenApiException('MODULE_DISABLED', 'This module is currently disabled.');
        }
    }
}

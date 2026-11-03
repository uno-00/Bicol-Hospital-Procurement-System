<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Models\Permission;
use App\Models\User;
use App\Support\Clock;
use Illuminate\Support\Collection;

final class PermissionResolver
{
    public function __construct(private readonly Clock $clock) {}

    /** @return Collection<int, Permission> */
    public function permissionsFor(User $user): Collection
    {
        $today = $this->clock->now()->format('Y-m-d');

        // An ended assignment stops granting at once, even on the day it ends.
        $roleIds = $user->userRoles()
            ->whereNull('ended_at')
            ->where('effective_from', '<=', $today)
            ->where(function ($query) use ($today): void {
                $query->whereNull('effective_to')->orWhere('effective_to', '>=', $today);
            })
            ->pluck('role_id');

        if ($roleIds->isEmpty()) {
            return collect();
        }

        return Permission::query()
            ->whereHas('roles', fn ($query) => $query->whereIn('roles.id', $roleIds))
            ->get()
            ->unique('code')
            ->values();
    }

    public function hasPermission(User $user, string $permissionCode): bool
    {
        return $this->permissionsFor($user)->contains('code', $permissionCode);
    }

    public function isPlatformAdministrator(User $user): bool
    {
        $today = $this->clock->now()->format('Y-m-d');

        return $user->userRoles()
            ->whereNull('ended_at')
            ->where('effective_from', '<=', $today)
            ->where(function ($query) use ($today): void {
                $query->whereNull('effective_to')->orWhere('effective_to', '>=', $today);
            })
            ->whereHas('role', fn ($query) => $query->where('is_platform_admin', true))
            ->exists();
    }
}

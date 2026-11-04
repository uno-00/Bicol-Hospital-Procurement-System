<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Models\Office;
use App\Models\Role;
use App\Models\User;
use App\Models\UserRole;
use DateTimeInterface;

/**
 * What the Users screens show: the accounts inside the viewer's office scope with their role
 * assignments (ended ones included), the roles that can be assigned, and the offices. People
 * are named by email, offices by code, as in the other workspaces.
 */
final class UserAdministrationQuery
{
    public function __construct(
        private readonly OfficeScopeChecker $scopes,
        private readonly UserAdministrationService $users,
    ) {}

    /** @return array<string, mixed> */
    public function workspace(User $viewer): array
    {
        $emails = User::query()->pluck('email', 'id');
        $names = User::query()->pluck('name', 'id');
        $offices = Office::query()->pluck('code', 'id');
        $roles = Role::query()->pluck('code', 'id');
        $accounts = User::query()->orderBy('name')->get()
            ->filter(fn (User $user): bool => $this->scopes->allows($viewer, $user->office_id));
        $assignments = UserRole::query()->whereIn('user_id', $accounts->pluck('id'))->orderBy('effective_from')->get()->groupBy('user_id');

        return [
            'users' => $accounts->map(fn (User $user): array => [
                'id' => $user->email,
                'key' => $user->id,
                'email' => $user->email,
                'name' => $user->name,
                'number' => (string) ($user->employee_number ?? ''),
                'position' => (string) ($user->position ?? ''),
                'phone' => (string) ($user->phone ?? ''),
                'status' => $user->auth_status?->value === 'pending' ? 'invited' : $user->auth_status?->value,
                'statusReason' => $user->status_reason,
                'statusChangedAt' => self::iso($user->status_changed_at),
                'officeCode' => $offices[$user->office_id] ?? null,
                'scope' => $this->users->scopeOf($user),
                'roleAssignments' => ($assignments[$user->id] ?? collect())->map(fn (UserRole $row): array => [
                    'id' => (string) $row->id,
                    'roleCode' => $roles[$row->role_id] ?? '',
                    'effectiveFrom' => $row->effective_from?->format('Y-m-d'),
                    'effectiveTo' => $row->effective_to?->format('Y-m-d'),
                    'basis' => (string) ($row->basis ?? ''),
                    'assignedById' => $emails[$row->assigned_by] ?? '',
                    'assignedByName' => $names[$row->assigned_by] ?? '',
                    'assignedAt' => self::iso($row->created_at),
                    'endedById' => $row->ended_by === null ? null : ($emails[$row->ended_by] ?? null),
                    'endedByName' => $row->ended_by === null ? null : ($names[$row->ended_by] ?? null),
                    'endedAt' => self::iso($row->ended_at),
                    'endReason' => $row->end_reason,
                ])->values()->all(),
                'createdAt' => self::iso($user->created_at),
                'updatedAt' => self::iso($user->updated_at),
                'recordVersion' => (int) $user->record_version,
            ])->values()->all(),
            'roles' => Role::query()->where('status', 'active')->orderBy('name')->with('permissions:id,code')->get()->map(fn (Role $role): array => [
                'code' => $role->code, 'name' => $role->name, 'isPlatformAdmin' => (bool) $role->is_platform_admin, 'permissions' => $role->permissions->pluck('code')->values()->all(),
            ])->all(),
            'offices' => Office::query()->where('status', 'active')->orderBy('name')->get()->map(fn (Office $office): array => [
                'code' => $office->code, 'name' => $office->name, 'type' => $office->type, 'parentCode' => $offices[$office->parent_id] ?? null,
            ])->all(),
        ];
    }

    /** @return list<array<string, mixed>> the active staff accounts, for people pickers */
    public function directory(): array
    {
        $today = now('UTC')->format('Y-m-d');
        $offices = Office::query()->pluck('code', 'id');

        return User::query()->where('auth_status', 'active')->orderBy('name')->get()->map(fn (User $user): array => [
            'email' => $user->email,
            'name' => $user->name,
            'position' => (string) ($user->position ?? ''),
            'officeCode' => $offices[$user->office_id] ?? null,
            'scope' => $this->users->scopeOf($user),
            'roleCodes' => UserRole::query()->where('user_id', $user->id)->whereNull('ended_at')->whereDate('effective_from', '<=', $today)
                ->where(fn ($query) => $query->whereNull('effective_to')->orWhereDate('effective_to', '>=', $today))
                ->with('role:id,code')->get()->pluck('role.code')->filter()->values()->all(),
        ])->values()->all();
    }

    private static function iso(?DateTimeInterface $at): ?string
    {
        return $at?->format(DATE_ATOM);
    }
}

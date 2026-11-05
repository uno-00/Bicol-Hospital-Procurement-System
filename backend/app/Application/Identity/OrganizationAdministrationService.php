<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use App\Models\Office;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserRole;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Exceptions\ForbiddenApiException;
use Illuminate\Support\Facades\DB;

/**
 * Administration → Offices and Roles: BRHMC's structure and role bundles kept on screen, from its
 * org chart and office orders. Nothing is deleted: an office is deactivated, a role's permissions are
 * replaced as a whole with the before and after in the audit trail. Permissions come only from the
 * catalogue (docs/10). A permission marked forbidden for platform administrators never goes into a
 * platform administrator role, and nobody changes a role they hold themselves.
 */
final class OrganizationAdministrationService
{
    public const OFFICE_TYPES = ['agency', 'office', 'service', 'department', 'division', 'section', 'unit', 'committee'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $audit,
    ) {}

    public function createOffice(string $code, string $name, string $type, ?string $parentCode, User $actor, ?string $requestId): Office
    {
        $this->authorization->authorize($actor, 'identity.office.manage', null, 'identity');
        $code = strtoupper(trim($code));

        if (Office::query()->where('code', $code)->exists()) {
            throw new BusinessValidationException('OFFICE_CODE_TAKEN', 'An office with this code already exists.', ['code' => [$code]]);
        }

        $this->type($type);
        $parent = $parentCode === null || $parentCode === '' ? null : $this->activeOffice($parentCode);

        return DB::transaction(function () use ($code, $name, $type, $parent, $actor, $requestId): Office {
            $office = Office::query()->create(['code' => $code, 'name' => trim($name), 'type' => $type, 'parent_id' => $parent?->id, 'status' => 'active']);
            $this->record($actor, 'identity.office.created', 'office', (string) $office->id, $office->id, null, $this->officeSnapshot($office), null, $requestId);

            return $office;
        });
    }

    /** @param  array{name?: string, type?: string, parent_code?: ?string, status?: string}  $changes */
    public function updateOffice(Office $office, array $changes, string $reason, User $actor, ?string $requestId): Office
    {
        $this->authorization->authorize($actor, 'identity.office.manage', null, 'identity');

        return DB::transaction(function () use ($office, $changes, $reason, $actor, $requestId): Office {
            $locked = Office::query()->whereKey($office->id)->lockForUpdate()->firstOrFail();
            $before = $this->officeSnapshot($locked);

            if (isset($changes['name'])) {
                $locked->name = trim($changes['name']);
            }

            if (isset($changes['type'])) {
                $locked->type = $this->type($changes['type']);
            }

            if (array_key_exists('parent_code', $changes)) {
                $parent = $changes['parent_code'] === null || $changes['parent_code'] === '' ? null : $this->activeOffice($changes['parent_code']);

                for ($walk = $parent; $walk !== null; $walk = $walk->parent_id === null ? null : Office::query()->find($walk->parent_id)) {
                    if ($walk->id === $locked->id) {
                        throw new BusinessValidationException('OFFICE_CYCLE', 'An office cannot be placed under itself or under one of its own sections.', ['parent_code' => [(string) $changes['parent_code']]]);
                    }
                }

                $locked->parent_id = $parent?->id;
            }

            if (isset($changes['status'])) {
                if (! in_array($changes['status'], ['active', 'inactive'], true)) {
                    throw new BusinessValidationException('OFFICE_STATUS_INVALID', 'An office is active or inactive.', ['status' => [$changes['status']]]);
                }

                if ($changes['status'] === 'inactive' && $locked->status === 'active') {
                    $problems = [];

                    if (Office::query()->where('parent_id', $locked->id)->where('status', 'active')->exists()) {
                        $problems[] = 'It still has active offices under it.';
                    }

                    if (User::query()->where('office_id', $locked->id)->where('auth_status', 'active')->exists()) {
                        $problems[] = 'Active staff accounts still belong to it; move them first.';
                    }

                    if ($problems !== []) {
                        throw new BusinessValidationException('OFFICE_IN_USE', 'This office cannot be deactivated yet.', ['status' => $problems]);
                    }
                }

                $locked->status = $changes['status'];
            }

            $locked->save();
            $this->record($actor, 'identity.office.updated', 'office', (string) $locked->id, $locked->id, $before, $this->officeSnapshot($locked), $reason, $requestId);

            return $locked;
        });
    }

    public function createRole(string $code, string $name, User $actor, ?string $requestId): Role
    {
        $this->authorization->authorize($actor, 'identity.role.manage', null, 'identity');
        $code = strtolower(trim($code));

        if (! preg_match('/^[a-z][a-z0-9_]{2,63}$/', $code)) {
            throw new BusinessValidationException('ROLE_CODE_INVALID', 'Use lowercase letters, digits and underscores (3 to 64).', ['code' => [$code]]);
        }

        if (Role::query()->where('code', $code)->exists()) {
            throw new BusinessValidationException('ROLE_CODE_TAKEN', 'A role with this code already exists.', ['code' => [$code]]);
        }

        return DB::transaction(function () use ($code, $name, $actor, $requestId): Role {
            // A new role is never a platform administrator role and starts with no permissions.
            $role = Role::query()->create(['code' => $code, 'name' => trim($name), 'is_platform_admin' => false, 'status' => 'active']);
            $this->record($actor, 'identity.role.created', 'role', (string) $role->id, null, null, ['code' => $code, 'name' => $role->name], null, $requestId);

            return $role;
        });
    }

    /** @param  list<string>  $permissionCodes  the role's full set after the change */
    public function setRolePermissions(Role $role, array $permissionCodes, string $reason, User $actor, ?string $requestId): Role
    {
        $this->authorization->authorize($actor, 'identity.role.manage', null, 'identity');
        $codes = array_values(array_unique($permissionCodes));
        $permissions = Permission::query()->whereIn('code', $codes)->get();
        $unknown = array_values(array_diff($codes, $permissions->pluck('code')->all()));

        if ($unknown !== []) {
            throw new BusinessValidationException('PERMISSION_UNKNOWN', 'These are not in the permission catalogue.', ['permissions' => $unknown]);
        }

        if ($role->is_platform_admin) {
            $forbidden = $permissions->where('forbidden_for_platform_admin', true)->pluck('code')->values()->all();

            if ($forbidden !== []) {
                throw new BusinessValidationException('PERMISSION_FORBIDDEN_FOR_ADMIN', 'A platform administrator role never holds procurement or approval permissions (segregation of duties).', ['permissions' => $forbidden]);
            }
        }

        $holds = UserRole::query()->where('user_id', $actor->id)->where('role_id', $role->id)
            ->whereDate('effective_from', '<=', now('Asia/Manila')->toDateString())
            ->where(fn ($query) => $query->whereNull('effective_to')->orWhereDate('effective_to', '>=', now('Asia/Manila')->toDateString()))
            ->exists();

        if ($holds) {
            throw new ForbiddenApiException('SELF_ROLE_EDIT', 'You hold this role, so another administrator changes its permissions.');
        }

        return DB::transaction(function () use ($role, $permissions, $reason, $actor, $requestId): Role {
            $locked = Role::query()->whereKey($role->id)->lockForUpdate()->firstOrFail();
            $before = $locked->permissions()->pluck('code')->sort()->values()->all();
            $locked->permissions()->sync($permissions->pluck('id')->all());
            $after = $permissions->pluck('code')->sort()->values()->all();
            $this->record($actor, 'identity.role.permissions_changed', 'role', (string) $locked->id, null, ['permissions' => $before], ['permissions' => $after, 'added' => array_values(array_diff($after, $before)), 'removed' => array_values(array_diff($before, $after))], $reason, $requestId);

            return $locked;
        });
    }

    private function type(string $type): string
    {
        if (! in_array($type, self::OFFICE_TYPES, true)) {
            throw new BusinessValidationException('OFFICE_TYPE_INVALID', 'Choose one of: '.implode(', ', self::OFFICE_TYPES).'.', ['type' => [$type]]);
        }

        return $type;
    }

    private function activeOffice(string $code): Office
    {
        return Office::query()->where('code', $code)->where('status', 'active')->first()
            ?? throw new BusinessValidationException('OFFICE_UNKNOWN', 'This office does not exist or is not active.', ['parent_code' => [$code]]);
    }

    /** @return array<string, mixed> */
    private function officeSnapshot(Office $office): array
    {
        return ['code' => $office->code, 'name' => $office->name, 'type' => $office->type, 'parent_id' => $office->parent_id, 'status' => $office->status];
    }

    /**
     * @param  array<string, mixed>|null  $before
     * @param  array<string, mixed>|null  $after
     */
    private function record(User $actor, string $action, string $type, string $id, ?int $officeId, ?array $before, ?array $after, ?string $reason, ?string $requestId): void
    {
        $this->audit->record(new AuditRecord('internal_user', (string) $actor->id, $action, $type, $id, $officeId, $before, $after, $reason, $requestId));
    }
}

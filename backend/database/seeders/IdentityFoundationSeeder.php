<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domain\Identity\AuthStatus;
use App\Domain\Identity\OfficeScopeType;
use App\Domain\Identity\PlatformPermissions;
use App\Models\Module;
use App\Models\Office;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

final class IdentityFoundationSeeder extends Seeder
{
    public function run(): void
    {
        foreach (PlatformPermissions::definitions() as $definition) {
            Permission::query()->updateOrCreate(
                ['code' => $definition['code']],
                [
                    'name' => $definition['name'],
                    'requires_step_up' => $definition['requires_step_up'] ?? false,
                    'forbidden_for_platform_admin' => $definition['forbidden_for_platform_admin'] ?? false,
                ],
            );
        }

        foreach ([
            ['code' => 'identity', 'name' => 'Identity and Access'],
            ['code' => 'admin', 'name' => 'Platform Administration'],
            ['code' => 'workflow', 'name' => 'Workflow'],
            ['code' => 'policy', 'name' => 'Policy and Reference Data'],
            ['code' => 'document', 'name' => 'Documents'],
            ['code' => 'audit', 'name' => 'Audit'],
            ['code' => 'audit', 'name' => 'Audit'],
            ['code' => 'notification', 'name' => 'Notifications'],
        ] as $module) {
            Module::query()->updateOrCreate(['code' => $module['code']], [
                'name' => $module['name'],
                'is_enabled' => true,
            ]);
        }

        $rootOffice = Office::query()->updateOrCreate(
            ['code' => 'BRHMC'],
            ['name' => 'Bicol Regional Hospital and Medical Center', 'type' => 'agency', 'status' => 'active'],
        );

        $planningOffice = Office::query()->updateOrCreate(
            ['code' => 'PLANNING'],
            [
                'parent_id' => $rootOffice->id,
                'name' => 'Planning and Budget Unit',
                'type' => 'division',
                'status' => 'active',
            ],
        );

        $platformRole = Role::query()->updateOrCreate(
            ['code' => 'platform_administrator'],
            ['name' => 'Platform Administrator', 'is_platform_admin' => true, 'status' => 'active'],
        );

        $platformPermissionIds = Permission::query()
            ->whereIn('code', [
                'identity.user.view',
                'identity.user.create',
                'identity.user.update',
                'identity.user.disable',
                'identity.role.view',
                'identity.role.assign',
                'identity.scope.assign',
                'identity.role.manage',
                'identity.permission.view',
                'identity.office.view',
                'identity.office.manage',
                'admin.module.view',
                'admin.module.toggle',
                'audit.trail.view',
            ])
            ->pluck('id');

        $platformRole->permissions()->sync($platformPermissionIds);

        $admin = User::query()->updateOrCreate(
            ['email' => 'admin@bpms.local'],
            [
                'name' => 'Platform Administrator',
                'password' => Hash::make('password'),
                'office_id' => $rootOffice->id,
                'auth_status' => AuthStatus::Active,
            ],
        );

        UserRole::query()->updateOrCreate(
            ['user_id' => $admin->id, 'role_id' => $platformRole->id, 'effective_from' => '2026-01-01'],
            ['effective_to' => null],
        );

        UserOfficeScope::query()->updateOrCreate(
            [
                'user_id' => $admin->id,
                'scope_type' => OfficeScopeType::AgencyWide->value,
                'effective_from' => '2026-01-01',
            ],
            ['office_id' => null, 'effective_to' => null],
        );

        User::query()->updateOrCreate(
            ['email' => 'planner@bpms.local'],
            [
                'name' => 'Planning Officer',
                'password' => Hash::make('password'),
                'office_id' => $planningOffice->id,
                'auth_status' => AuthStatus::Active,
            ],
        );
    }
}

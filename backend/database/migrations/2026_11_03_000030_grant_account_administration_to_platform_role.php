<?php

declare(strict_types=1);

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Migrations\Migration;

/**
 * Databases seeded before account administration existed: the platform administrator role gets
 * the permissions to disable accounts, assign roles and assign office scope, as the
 * IdentityFoundationSeeder now grants on a fresh database. Nothing happens on an empty database.
 */
return new class extends Migration
{
    public function up(): void
    {
        $role = Role::query()->where('code', 'platform_administrator')->first();

        if ($role === null) {
            return;
        }

        $role->permissions()->syncWithoutDetaching(
            Permission::query()->whereIn('code', ['identity.user.disable', 'identity.role.assign', 'identity.scope.assign'])->pluck('id'),
        );
    }

    public function down(): void
    {
        // Permissions granted to a role are not taken back by a rollback; a role edit does that.
    }
};

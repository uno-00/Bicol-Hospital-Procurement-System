<?php

declare(strict_types=1);

namespace Tests\Feature\Identity;

use App\Domain\Identity\AuthStatus;
use App\Domain\Identity\OfficeScopeType;
use App\Models\Module;
use App\Models\Office;
use App\Models\Permission;
use App\Models\Role;
use App\Models\SupplierAccount;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use Database\Seeders\IdentityFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

final class IdentityFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(IdentityFoundationSeeder::class);
    }

    #[Test]
    public function internal_user_can_log_in_with_session_and_view_profile(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'admin@bpms.local',
            'password' => 'password',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.guard', 'internal')
            ->assertJsonPath('data.user.email', 'admin@bpms.local');

        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.permissions', fn ($permissions) => in_array('identity.user.view', $permissions, true));
    }

    #[Test]
    public function supplier_account_can_log_in_on_the_supplier_guard(): void
    {
        $account = SupplierAccount::factory()->create([
            'email' => 'supplier@example.com',
            'auth_status' => AuthStatus::Active,
        ]);

        $this->postJson('/api/v1/supplier/auth/login', [
            'email' => 'supplier@example.com',
            'password' => 'password',
        ])->assertOk()->assertJsonPath('data.guard', 'supplier');

        $this->getJson('/api/v1/supplier/auth/me')
            ->assertOk()
            ->assertJsonPath('data.account.email', 'supplier@example.com');
    }

    #[Test]
    public function supplier_session_cannot_access_internal_routes(): void
    {
        $account = SupplierAccount::factory()->create([
            'email' => 'supplier@example.com',
            'auth_status' => AuthStatus::Active,
        ]);

        $this->actingAs($account, 'supplier');

        $this->getJson('/api/v1/users')->assertUnauthorized();
        $this->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    #[Test]
    public function internal_session_cannot_access_supplier_routes(): void
    {
        $admin = User::query()->where('email', 'admin@bpms.local')->firstOrFail();
        $this->actingAs($admin, 'internal');

        $this->getJson('/api/v1/supplier/auth/me')->assertUnauthorized();
    }

    #[Test]
    public function protected_route_requires_permission(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'internal');

        $this->getJson('/api/v1/users')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');
    }

    #[Test]
    public function disabled_module_returns_403(): void
    {
        $admin = User::query()->where('email', 'admin@bpms.local')->firstOrFail();
        $this->actingAs($admin, 'internal');

        Module::query()->where('code', 'identity')->update(['is_enabled' => false]);

        $this->getJson('/api/v1/users')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'MODULE_DISABLED');
    }

    #[Test]
    public function office_scope_denies_records_outside_the_users_scope(): void
    {
        $office = Office::factory()->create();
        $otherOffice = Office::factory()->create();

        $permission = Permission::query()->where('code', 'identity.user.view')->firstOrFail();
        $role = Role::query()->create([
            'code' => 'scoped_viewer',
            'name' => 'Scoped Viewer',
            'is_platform_admin' => false,
            'status' => 'active',
        ]);
        $role->permissions()->sync([$permission->id]);

        $user = User::factory()->create(['office_id' => $office->id]);
        UserRole::query()->create([
            'user_id' => $user->id,
            'role_id' => $role->id,
            'effective_from' => '2026-01-01',
        ]);
        UserOfficeScope::query()->create([
            'user_id' => $user->id,
            'office_id' => $office->id,
            'scope_type' => OfficeScopeType::OwnOffice,
            'effective_from' => '2026-01-01',
        ]);

        $this->actingAs($user, 'internal');

        $this->getJson('/api/v1/platform/identity/scope-probe?scope_office_id='.$otherOffice->id)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'SCOPE_DENIED');
    }

    #[Test]
    public function step_up_required_permission_fails_when_provider_is_disabled(): void
    {
        $admin = User::query()->where('email', 'admin@bpms.local')->firstOrFail();
        $role = Role::query()->where('code', 'platform_administrator')->firstOrFail();
        $assignPermission = Permission::query()->where('code', 'identity.role.assign')->firstOrFail();
        $role->permissions()->syncWithoutDetaching([$assignPermission->id]);

        $this->actingAs($admin, 'internal');

        $this->postJson('/api/v1/platform/identity/step-up-probe')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'STEP_UP_UNAVAILABLE');
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature\Identity;

use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Models\AuditEvent;
use App\Models\Office;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\Identity\VerifiedStepUpAuthProvider;
use Tests\TestCase;

/** Administration → Offices and Roles: kept on screen, nothing deleted, segregation of duties held. */
final class OrganizationAdministrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_offices_and_roles_are_changed_with_audit_and_without_bypassing_segregation_of_duties(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->app->instance(StepUpAuthProvider::class, new VerifiedStepUpAuthProvider);
        $admin = User::query()->where('email', 'k.dizon@bpms.local')->firstOrFail();
        $this->actingAs($admin, 'internal');
        config(['security.rate_limits.sensitive.max_attempts' => 100]); // many sensitive calls in one test
        $root = Office::query()->whereNull('parent_id')->orderBy('id')->firstOrFail();

        // Offices: create, rename, no cycles, deactivate only when empty.
        $this->postJson('/api/v1/admin/offices', ['code' => 'TST', 'name' => 'Test Section', 'type' => 'section', 'parent_code' => $root->code])->assertCreated();
        $this->postJson('/api/v1/admin/offices', ['code' => 'TST', 'name' => 'Again', 'type' => 'section'])->assertUnprocessable()->assertJsonPath('error.code', 'OFFICE_CODE_TAKEN');
        $this->postJson('/api/v1/admin/offices', ['code' => 'TS2', 'name' => 'Bad type', 'type' => 'galaxy'])->assertUnprocessable()->assertJsonPath('error.code', 'OFFICE_TYPE_INVALID');
        $this->postJson('/api/v1/admin/offices', ['code' => 'TSU', 'name' => 'Test Unit', 'type' => 'unit', 'parent_code' => 'TST'])->assertCreated();
        $tst = Office::query()->where('code', 'TST')->firstOrFail();
        $this->patchJson("/api/v1/admin/offices/TST", ['parent_code' => 'TSU', 'reason' => 'Test cycle.'])->assertUnprocessable()->assertJsonPath('error.code', 'OFFICE_CYCLE');
        $this->patchJson("/api/v1/admin/offices/TST", ['status' => 'inactive', 'reason' => 'Merged (test).'])->assertUnprocessable()->assertJsonPath('error.code', 'OFFICE_IN_USE');
        $this->patchJson("/api/v1/admin/offices/TST", ['name' => 'Testing Section', 'reason' => 'Renamed by office order (test).'])->assertOk();
        $tsu = Office::query()->where('code', 'TSU')->firstOrFail();
        $this->patchJson("/api/v1/admin/offices/TSU", ['status' => 'inactive', 'reason' => 'Dissolved (test).'])->assertOk();
        $this->assertSame('inactive', $tsu->fresh()->status);
        $this->assertSame('Testing Section', $tst->fresh()->name);
        $this->assertTrue(AuditEvent::query()->where('action', 'identity.office.updated')->exists());

        // Roles: new roles start empty and are never platform administrator roles; only catalogue permissions.
        $this->postJson('/api/v1/admin/roles', ['code' => 'pharmacy_reviewer', 'name' => 'Pharmacy reviewer'])->assertCreated();
        $this->assertFalse(Role::query()->where('code', 'pharmacy_reviewer')->sole()->is_platform_admin);
        $this->putJson('/api/v1/admin/roles/pharmacy_reviewer/permissions', ['permissions' => ['procurement.pr.view', 'made.up.permission'], 'reason' => 'Test.'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'PERMISSION_UNKNOWN');
        $this->putJson('/api/v1/admin/roles/pharmacy_reviewer/permissions', ['permissions' => ['identity.office.view'], 'reason' => 'Office Order (test).'])->assertOk();
        $this->assertSame(['identity.office.view'], Role::query()->where('code', 'pharmacy_reviewer')->sole()->permissions()->pluck('code')->all());
        $this->assertTrue(AuditEvent::query()->where('action', 'identity.role.permissions_changed')->exists());

        // A platform administrator role never receives a forbidden permission; nobody edits a role they hold.
        Role::query()->create(['code' => 'second_platform_admin', 'name' => 'Second administrator', 'is_platform_admin' => true, 'status' => 'active']);
        $this->putJson('/api/v1/admin/roles/second_platform_admin/permissions', ['permissions' => ['workflow.gate.override'], 'reason' => 'Test.'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'PERMISSION_FORBIDDEN_FOR_ADMIN');
        $held = Role::query()->whereKey(\App\Models\UserRole::query()->where('user_id', $admin->id)->value('role_id'))->firstOrFail();
        $this->putJson("/api/v1/admin/roles/{$held->code}/permissions", ['permissions' => [], 'reason' => 'Test.'])->assertForbidden()->assertJsonPath('error.code', 'SELF_ROLE_EDIT');

        // Other staff cannot.
        $this->actingAs(User::query()->where('email', 'j.morales@bpms.local')->firstOrFail(), 'internal');
        $this->postJson('/api/v1/admin/roles', ['code' => 'sneaky_role', 'name' => 'x'])->assertForbidden();
    }
}

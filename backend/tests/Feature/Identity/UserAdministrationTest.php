<?php

declare(strict_types=1);

namespace Tests\Feature\Identity;

use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Models\AuditEvent;
use App\Models\Role;
use App\Models\User;
use App\Models\UserRole;
use Database\Seeders\IdentityFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\Support\Identity\VerifiedStepUpAuthProvider;
use Tests\TestCase;

/** Administration → Users against the backend: accounts, status, roles, scope and audit. */
final class UserAdministrationTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(IdentityFoundationSeeder::class);
        $this->app->instance(StepUpAuthProvider::class, new VerifiedStepUpAuthProvider);
        $this->admin = User::query()->where('email', 'admin@bpms.local')->firstOrFail();
        $this->actingAs($this->admin, 'internal');
        Role::query()->create(['code' => 'budget_officer', 'name' => 'Budget Officer', 'is_platform_admin' => false, 'status' => 'active']);
    }

    private function createAccount(string $email = 'j.cruz@bpms.local'): User
    {
        $response = $this->postJson('/api/v1/admin/users', [
            'name' => 'Juan Cruz', 'email' => $email, 'office_code' => 'PLANNING', 'scope' => 'own_office',
            'employee_number' => 'E-0101', 'position' => 'Administrative Officer III', 'phone' => '0917 000 0000',
        ])->assertCreated();
        $user = User::query()->where('email', $email)->firstOrFail();
        $this->assertTrue(Hash::check($response->json('data.temporary_password'), $user->password));

        return $user;
    }

    public function test_an_account_is_created_listed_and_audited(): void
    {
        $user = $this->createAccount();

        $this->postJson('/api/v1/admin/users', ['name' => 'Again', 'email' => 'j.cruz@bpms.local', 'office_code' => 'PLANNING', 'scope' => 'own_office'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'EMAIL_TAKEN');

        $row = collect($this->getJson('/api/v1/admin/identity/workspace')->assertOk()->json('data.users'))->firstWhere('email', 'j.cruz@bpms.local');
        $this->assertSame('Administrative Officer III', $row['position']);
        $this->assertSame('PLANNING', $row['officeCode']);
        $this->assertSame('own_office', $row['scope']);
        $this->assertSame('active', $row['status']);
        $this->assertTrue(AuditEvent::query()->where('action', 'identity.user.created')->where('entity_id', (string) $user->id)->exists());

        $this->patchJson("/api/v1/admin/users/{$user->id}", ['position' => 'Administrative Officer IV', 'scope' => 'agency_wide'], ['If-Match' => '"1"'])->assertOk();
        $row = collect($this->getJson('/api/v1/admin/identity/workspace')->json('data.users'))->firstWhere('email', 'j.cruz@bpms.local');
        $this->assertSame('Administrative Officer IV', $row['position']);
        $this->assertSame('agency_wide', $row['scope']);
        $this->assertTrue(AuditEvent::query()->where('action', 'identity.user.updated')->exists());
    }

    public function test_roles_are_assigned_and_ended_with_a_basis_and_never_deleted(): void
    {
        $user = $this->createAccount();

        $this->postJson("/api/v1/admin/users/{$user->id}/roles", ['role_code' => 'budget_officer', 'effective_from' => '2026-01-01', 'basis' => 'Office Order 2026-010'])
            ->assertCreated();
        $this->postJson("/api/v1/admin/users/{$user->id}/roles", ['role_code' => 'budget_officer', 'effective_from' => '2026-01-01', 'basis' => 'Again'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'ROLE_ALREADY_HELD');
        $this->postJson("/api/v1/admin/users/{$user->id}/roles", ['role_code' => 'platform_administrator', 'effective_from' => '2026-01-01', 'basis' => 'Office Order'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'PLATFORM_ADMIN_SEPARATION');
        $this->postJson("/api/v1/admin/users/{$user->id}/roles", ['role_code' => 'budget_officer', 'effective_from' => '2026-01-01'])
            ->assertUnprocessable();

        $assignment = UserRole::query()->where('user_id', $user->id)->sole();
        $this->postJson("/api/v1/admin/users/{$user->id}/roles/{$assignment->id}/end", ['reason' => 'Transferred to another office'])->assertOk();

        $this->assertSame(1, UserRole::query()->where('user_id', $user->id)->count());
        $row = collect($this->getJson('/api/v1/admin/identity/workspace')->json('data.users'))->firstWhere('email', 'j.cruz@bpms.local');
        $this->assertSame('Office Order 2026-010', $row['roleAssignments'][0]['basis']);
        $this->assertSame('Transferred to another office', $row['roleAssignments'][0]['endReason']);
        $this->assertSame('admin@bpms.local', $row['roleAssignments'][0]['endedById']);
        $this->assertTrue(AuditEvent::query()->where('action', 'identity.role.ended')->exists());
    }

    public function test_status_changes_need_a_reason_and_a_disabled_account_cannot_sign_in(): void
    {
        $user = $this->createAccount();

        $this->postJson("/api/v1/admin/users/{$user->id}/status", ['action' => 'disable', 'reason' => ''], ['If-Match' => '"1"'])->assertUnprocessable();
        $this->postJson("/api/v1/admin/users/{$user->id}/status", ['action' => 'unlock', 'reason' => 'Test'], ['If-Match' => '"1"'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'INVALID_TRANSITION');
        $this->postJson("/api/v1/admin/users/{$user->id}/status", ['action' => 'disable', 'reason' => 'Resigned'], ['If-Match' => '"1"'])
            ->assertOk()->assertJsonPath('data.status', 'disabled');
        $this->assertTrue(AuditEvent::query()->where('action', 'identity.user.disable')->where('reason', 'Resigned')->exists());

        $user->forceFill(['password' => Hash::make('known-password')])->save();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/auth/login', ['email' => 'j.cruz@bpms.local', 'password' => 'known-password'])->assertForbidden();
    }

    public function test_nobody_administers_their_own_account_and_others_need_the_permission(): void
    {
        $this->postJson("/api/v1/admin/users/{$this->admin->id}/status", ['action' => 'lock', 'reason' => 'Self'], ['If-Match' => '"'.$this->admin->record_version.'"'])
            ->assertForbidden()->assertJsonPath('error.code', 'SELF_ADMINISTRATION');
        $this->postJson("/api/v1/admin/users/{$this->admin->id}/roles", ['role_code' => 'budget_officer', 'effective_from' => '2026-01-01', 'basis' => 'Self'])
            ->assertForbidden();

        $other = $this->createAccount('other@bpms.local');
        $this->actingAs($other, 'internal');
        $this->getJson('/api/v1/admin/identity/workspace')->assertForbidden();
        $this->postJson('/api/v1/admin/users', ['name' => 'X', 'email' => 'x@bpms.local', 'office_code' => 'PLANNING', 'scope' => 'own_office'])->assertForbidden();
    }

    public function test_a_one_time_password_must_be_changed_before_anything_else(): void
    {
        $user = $this->createAccount();
        $this->assertTrue($user->fresh()->must_change_password);

        $user->forceFill(['password' => Hash::make('one-time-password-1')])->save();
        $this->actingAs($user->fresh(), 'internal');
        $this->getJson('/api/v1/notifications')->assertForbidden()->assertJsonPath('error.code', 'PASSWORD_CHANGE_REQUIRED');
        $this->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.user.must_change_password', true);
        $this->postJson('/api/v1/auth/password', ['current_password' => 'wrong', 'new_password' => 'a-new-long-password'])->assertUnprocessable()->assertJsonPath('error.code', 'PASSWORD_INCORRECT');
        $this->postJson('/api/v1/auth/password', ['current_password' => 'one-time-password-1', 'new_password' => 'short'])->assertUnprocessable()->assertJsonPath('error.code', 'PASSWORD_WEAK');
        $this->postJson('/api/v1/auth/password', ['current_password' => 'one-time-password-1', 'new_password' => 'a-new-long-password'])->assertOk();
        $this->assertFalse($user->fresh()->must_change_password);
        $this->assertTrue(Hash::check('a-new-long-password', $user->fresh()->password));

        $this->actingAs($this->admin, 'internal');
        $reset = $this->postJson("/api/v1/admin/users/{$user->id}/password-reset")->assertOk()->json('data.temporary_password');
        $this->assertTrue(Hash::check($reset, $user->fresh()->password));
        $this->assertTrue($user->fresh()->must_change_password);
        $this->postJson("/api/v1/admin/users/{$this->admin->id}/password-reset")->assertForbidden();
        $this->assertTrue(AuditEvent::query()->where('action', 'identity.user.password_reset')->exists());
    }

    public function test_staff_reset_a_forgotten_password_by_email_and_everyone_reads_the_directory(): void
    {
        \Illuminate\Support\Facades\Mail::fake();
        $user = $this->createAccount();
        $this->app['auth']->forgetGuards();

        $this->postJson('/api/v1/auth/password/forgot', ['email' => 'nobody@bpms.local'])->assertStatus(202);
        $this->postJson('/api/v1/auth/password/forgot', ['email' => 'j.cruz@bpms.local'])->assertStatus(202);
        $mail = \Illuminate\Support\Facades\Mail::sent(\App\Mail\SupplierAccountMail::class, fn ($m) => $m->hasTo('j.cruz@bpms.local'))->last();
        $this->assertNotNull($mail);
        $this->assertCount(1, \Illuminate\Support\Facades\Mail::sent(\App\Mail\SupplierAccountMail::class));

        $this->postJson('/api/v1/auth/password/reset', ['token' => 'wrong', 'password' => 'a-new-long-password'])->assertUnprocessable()->assertJsonPath('error.code', 'TOKEN_INVALID');
        $this->postJson('/api/v1/auth/password/reset', ['token' => $mail->token, 'password' => 'a-new-long-password'])->assertOk();
        $this->assertTrue(Hash::check('a-new-long-password', $user->fresh()->password));
        $this->assertFalse($user->fresh()->must_change_password);
        $this->postJson('/api/v1/auth/password/reset', ['token' => $mail->token, 'password' => 'another-long-password'])->assertUnprocessable();

        $this->actingAs($user->fresh(), 'internal');
        $row = collect($this->getJson('/api/v1/directory')->assertOk()->json('data'))->firstWhere('email', 'j.cruz@bpms.local');
        $this->assertSame('PLANNING', $row['officeCode']);
        $this->assertArrayNotHasKey('phone', $row);
    }
}

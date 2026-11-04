<?php

declare(strict_types=1);

namespace Tests\Feature\Identity;

use App\Models\AuditEvent;
use App\Models\Module;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Administration screens against the backend: policies, lists, holidays, modules, log and audit, by permission. */
final class PlatformAdministrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_workspace_follows_permissions_and_changes_are_audited(): void
    {
        $this->seed(DatabaseSeeder::class);
        $admin = User::query()->where('email', 'k.dizon@bpms.local')->firstOrFail();
        $this->actingAs($admin, 'internal');

        $this->postJson('/api/v1/calendars/brhmc.default/entries', ['entry_date' => '2027-06-12', 'entry_type' => 'holiday', 'name' => 'Independence Day', 'effective_from' => '2026-01-01'])->assertCreated();
        $workspace = $this->getJson('/api/v1/admin/platform/workspace')->assertOk()->json('data');
        $this->assertSame('Independence Day', collect($workspace['holidays'])->firstWhere('date', '2027-06-12')['name']);
        $this->assertIsArray($workspace['modules']);
        $this->assertIsArray($workspace['policies']);
        $this->assertTrue(AuditEvent::query()->where('action', 'calendar.entry.added')->exists());

        $this->patchJson('/api/v1/admin/modules/audit', ['enabled' => false, 'reason' => 'Test only'])->assertUnprocessable()->assertJsonPath('error.code', 'MODULE_CORE');
        $optional = Module::query()->whereNotIn('code', ['identity', 'admin', 'audit', 'workflow', 'policy'])->value('code');
        $this->patchJson("/api/v1/admin/modules/{$optional}", ['enabled' => false, 'reason' => 'Maintenance window (test)'])->assertOk()->assertJsonPath('data.enabled', false);
        $this->assertTrue(AuditEvent::query()->where('action', 'admin.module.toggled')->where('reason', 'Maintenance window (test)')->exists());

        // An end-user sees none of it.
        $this->actingAs(User::query()->where('email', 'j.morales@bpms.local')->firstOrFail(), 'internal');
        $workspace = $this->getJson('/api/v1/admin/platform/workspace')->assertOk()->json('data');
        $this->assertNull($workspace['policies']);
        $this->assertNull($workspace['modules']);
        $this->assertNull($workspace['auditEvents']);
        $this->patchJson("/api/v1/admin/modules/{$optional}", ['enabled' => true, 'reason' => 'Not allowed'])->assertForbidden();
    }
}

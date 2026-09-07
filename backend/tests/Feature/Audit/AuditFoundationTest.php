<?php

declare(strict_types=1);

namespace Tests\Feature\Audit;

use App\Application\Audit\AuditChainVerifier;
use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Domain\Audit\AuditRecord;
use App\Domain\Identity\OfficeScopeType;
use App\Models\AuditEvent;
use App\Models\Office;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use Database\Seeders\IdentityFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

final class AuditFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(IdentityFoundationSeeder::class);
    }

    #[Test]
    public function audit_recorder_builds_a_verifiable_hash_chain(): void
    {
        $recorder = app(AuditEventRecorder::class);
        $verifier = app(AuditChainVerifier::class);

        $recorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: '1',
            action: 'identity.user.viewed',
            entityType: 'user',
            entityId: '1',
        ));

        $recorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: '1',
            action: 'identity.user.updated',
            entityType: 'user',
            entityId: '1',
            newData: ['name' => 'Updated'],
        ));

        $result = $verifier->verify();

        $this->assertTrue($result['valid']);
        $this->assertSame(2, $result['checked']);
        $this->assertSame(1, AuditEvent::query()->orderBy('sequence')->value('sequence'));
        $this->assertNotSame(
            AuditEvent::query()->orderBy('sequence')->value('event_hash'),
            AuditEvent::query()->orderByDesc('sequence')->value('event_hash'),
        );
    }

    #[Test]
    public function verify_command_skips_checkpoint_when_chain_is_empty(): void
    {
        $this->artisan('audit:verify-chain', ['--checkpoint' => true])
            ->assertSuccessful()
            ->expectsOutputToContain('No checkpoint written');
    }

    #[Test]
    public function verify_command_is_idempotent_when_checkpoint_already_exists(): void
    {
        app(AuditEventRecorder::class)->record(new AuditRecord(
            actorType: 'system',
            actorId: null,
            action: 'audit.probe',
            entityType: 'platform',
            entityId: 'probe',
        ));

        $this->artisan('audit:verify-chain', ['--checkpoint' => true])->assertSuccessful();
        $this->artisan('audit:verify-chain', ['--checkpoint' => true])
            ->assertSuccessful()
            ->expectsOutputToContain('Checkpoint already exists at sequence 1');

        $this->assertSame(1, \App\Models\AuditCheckpoint::query()->count());
    }

    #[Test]
    public function verify_command_writes_checkpoint_on_success(): void
    {
        app(AuditEventRecorder::class)->record(new AuditRecord(
            actorType: 'system',
            actorId: null,
            action: 'audit.probe',
            entityType: 'platform',
            entityId: 'probe',
        ));

        $this->artisan('audit:verify-chain', [
            '--checkpoint' => true,
            '--note' => 'Test checkpoint',
        ])->assertSuccessful();

        $this->assertDatabaseHas('audit_checkpoints', [
            'sequence_end' => 1,
            'note' => 'Test checkpoint',
        ]);
    }

    #[Test]
    public function scoped_search_hides_events_outside_office_scope(): void
    {
        $recorder = app(AuditEventRecorder::class);
        $officeA = Office::query()->where('code', 'PLANNING')->firstOrFail();
        $officeB = Office::factory()->create();

        $recorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: '1',
            action: 'planning.probe',
            entityType: 'proposal',
            entityId: 'A',
            officeId: $officeA->id,
        ));

        $recorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: '2',
            action: 'planning.probe',
            entityType: 'proposal',
            entityId: 'B',
            officeId: $officeB->id,
        ));

        $viewerRole = Role::query()->create([
            'code' => 'audit_viewer',
            'name' => 'Audit Viewer',
            'is_platform_admin' => false,
            'status' => 'active',
        ]);
        $viewerRole->permissions()->sync([
            Permission::query()->where('code', 'audit.trail.view')->value('id'),
        ]);

        $viewer = User::factory()->create(['office_id' => $officeA->id]);
        UserRole::query()->create([
            'user_id' => $viewer->id,
            'role_id' => $viewerRole->id,
            'effective_from' => '2026-01-01',
        ]);
        UserOfficeScope::query()->create([
            'user_id' => $viewer->id,
            'office_id' => $officeA->id,
            'scope_type' => OfficeScopeType::OwnOffice,
            'effective_from' => '2026-01-01',
        ]);

        $this->actingAs($viewer, 'internal');

        $response = $this->getJson('/api/v1/audit/events');

        $response->assertOk()->assertJsonCount(1, 'data');
        $this->assertSame('A', $response->json('data.0.entity_id'));
    }

    #[Test]
    public function export_records_an_audit_event_when_step_up_is_verified(): void
    {
        $this->app->instance(StepUpAuthProvider::class, new VerifiedStepUpAuthProvider);

        $admin = User::query()->where('email', 'admin@bpms.local')->firstOrFail();
        $role = Role::query()->where('code', 'platform_administrator')->firstOrFail();
        $exportPermission = Permission::query()->where('code', 'audit.trail.export')->firstOrFail();
        $role->permissions()->syncWithoutDetaching([$exportPermission->id]);

        app(AuditEventRecorder::class)->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $admin->id,
            action: 'planning.probe',
            entityType: 'proposal',
            entityId: 'EXP-1',
        ));

        $this->actingAs($admin, 'internal');

        $beforeCount = AuditEvent::query()->count();

        $this->postJson('/api/v1/audit/export')
            ->assertOk()
            ->assertHeader('content-disposition');

        $this->assertSame($beforeCount + 1, AuditEvent::query()->count());
        $this->assertTrue(
            AuditEvent::query()->where('action', 'audit.trail.exported')->exists(),
        );
    }

    #[Test]
    public function mysql_triggers_reject_audit_event_mutation(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('MySQL append-only triggers are not installed for SQLite tests.');
        }

        app(AuditEventRecorder::class)->record(new AuditRecord(
            actorType: 'system',
            actorId: null,
            action: 'audit.probe',
            entityType: 'platform',
            entityId: 'immutable',
        ));

        $event = AuditEvent::query()->firstOrFail();

        $this->expectException(\Illuminate\Database\QueryException::class);
        DB::table('audit_events')->where('id', $event->id)->update(['action' => 'tampered']);
    }
}

final class VerifiedStepUpAuthProvider implements StepUpAuthProvider
{
    public function isEnabled(): bool
    {
        return true;
    }

    public function isVerified(Request $request): bool
    {
        return true;
    }
}

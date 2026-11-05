<?php

declare(strict_types=1);

namespace Tests\Feature\Identity;

use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Models\AuditEvent;
use App\Models\SignatoryDesignation;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\Identity\VerifiedStepUpAuthProvider;
use Tests\TestCase;

/** Administration → Signatories: designations with a basis, one holder at a time, never the administrator. */
final class SignatoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_designations_replace_each_other_and_the_administrator_is_never_a_signatory(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->app->instance(StepUpAuthProvider::class, new VerifiedStepUpAuthProvider);
        $admin = User::query()->where('email', 'k.dizon@bpms.local')->firstOrFail();
        $this->actingAs($admin, 'internal');

        $designate = fn (string $email, string $from) => $this->postJson('/api/v1/admin/signatories', ['position' => 'chief_accountant', 'user_email' => $email, 'effective_from' => $from, 'basis' => 'Office Order 2026-050 (test)']);
        $designate('t.aquino@bpms.local', '2026-01-01')->assertCreated();
        $designate('k.dizon@bpms.local', '2026-02-01')->assertForbidden()->assertJsonPath('error.code', 'SELF_DESIGNATION');
        $designate('j.ramos@bpms.local', '2026-06-01')->assertCreated();
        $this->postJson('/api/v1/admin/signatories', ['position' => 'treasurer', 'user_email' => 'j.ramos@bpms.local', 'effective_from' => '2026-06-01', 'basis' => 'x'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'POSITION_UNKNOWN');

        $rows = SignatoryDesignation::query()->where('position', 'chief_accountant')->orderBy('effective_from')->get();
        $this->assertCount(2, $rows);
        $this->assertSame('2026-05-31', $rows[0]->effective_to?->format('Y-m-d'));
        $this->assertNull($rows[1]->effective_to);
        $this->assertTrue(AuditEvent::query()->where('action', 'identity.signatory.designated')->exists());

        // Every staff member reads them (the printed forms need the names); only administrators change them.
        $this->actingAs(User::query()->where('email', 'j.morales@bpms.local')->firstOrFail(), 'internal');
        $this->assertCount(2, $this->getJson('/api/v1/signatories')->assertOk()->json('data.designations'));
        $this->postJson("/api/v1/admin/signatories/{$rows[1]->id}/end", ['reason' => 'x'])->assertForbidden();
    }
}

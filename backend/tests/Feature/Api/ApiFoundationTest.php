<?php

declare(strict_types=1);

namespace Tests\Feature\Api;

use App\Models\User;
use Database\Seeders\IdentityFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

final class ApiFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(IdentityFoundationSeeder::class);
    }

    private function actingAsPlatformAdmin(): User
    {
        $admin = User::query()->where('email', 'admin@bpms.local')->firstOrFail();
        $this->actingAs($admin, 'internal');

        return $admin;
    }

    #[Test]
    public function platform_meta_is_available_under_api_v1(): void
    {
        $response = $this->getJson('/api/v1/platform/meta');

        $response->assertOk()
            ->assertJsonPath('data.api_version', 'v1')
            ->assertHeader('X-Request-Id');
    }

    #[Test]
    public function errors_use_the_standard_envelope_with_request_id(): void
    {
        $this->actingAsPlatformAdmin();

        $response = $this->patchJson('/api/v1/users/999', ['name' => 'Test']);

        $response->assertNotFound()
            ->assertJsonPath('error.code', 'NOT_FOUND')
            ->assertJsonStructure(['error' => ['code', 'message', 'request_id']])
            ->assertHeader('X-Request-Id');
    }

    #[Test]
    public function users_index_supports_allowlisted_pagination_and_filters(): void
    {
        $this->actingAsPlatformAdmin();

        User::factory()->create(['email' => 'alpha@example.com', 'name' => 'Alpha']);
        User::factory()->create(['email' => 'beta@example.com', 'name' => 'Beta']);

        $response = $this->getJson('/api/v1/users?filter[email]=alpha&sort=-name&per_page=1');

        $response->assertOk()
            ->assertJsonPath('meta.pagination.per_page', 1)
            ->assertJsonPath('meta.pagination.total', 1)
            ->assertJsonCount(1, 'data');
    }

    #[Test]
    public function disallowed_sort_returns_422_with_field_errors(): void
    {
        $this->actingAsPlatformAdmin();

        $response = $this->getJson('/api/v1/users?sort=password');

        $response->assertUnprocessable()
            ->assertJsonPath('error.code', 'INVALID_SORT')
            ->assertJsonStructure(['error' => ['field_errors']]);
    }

    #[Test]
    public function command_requires_idempotency_key(): void
    {
        $response = $this->postJson('/api/v1/platform/commands/echo', ['probe' => true]);

        $response->assertUnprocessable()
            ->assertJsonPath('error.code', 'IDEMPOTENCY_KEY_REQUIRED');
    }

    #[Test]
    public function idempotent_command_replays_the_same_response(): void
    {
        $headers = ['Idempotency-Key' => 'probe-key-001'];

        $first = $this->postJson('/api/v1/platform/commands/echo', ['probe' => true], $headers);
        $second = $this->postJson('/api/v1/platform/commands/echo', ['probe' => false], $headers);

        $first->assertCreated();
        $second->assertCreated()
            ->assertHeader('Idempotency-Replayed', 'true')
            ->assertJsonPath('data.payload.probe', true);
    }

    #[Test]
    public function patch_requires_if_match_and_increments_record_version(): void
    {
        $this->actingAsPlatformAdmin();

        $user = User::factory()->create(['name' => 'Before']);

        $missing = $this->patchJson('/api/v1/users/'.$user->id, ['name' => 'After']);
        $missing->assertConflict()->assertJsonPath('error.code', 'VERSION_REQUIRED');

        $ok = $this->patchJson('/api/v1/users/'.$user->id, ['name' => 'After'], [
            'If-Match' => '"1"',
        ]);

        $ok->assertOk()
            ->assertJsonPath('data.name', 'After')
            ->assertJsonPath('data.record_version', 2);

        $stale = $this->patchJson('/api/v1/users/'.$user->id, ['name' => 'Stale'], [
            'If-Match' => '"1"',
        ]);

        $stale->assertConflict()->assertJsonPath('error.code', 'VERSION_CONFLICT');
    }
}

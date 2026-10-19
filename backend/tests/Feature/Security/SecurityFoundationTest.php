<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use Database\Seeders\IdentityFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

final class SecurityFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(IdentityFoundationSeeder::class);
        RateLimiter::clear('auth');
    }

    #[Test]
    public function api_responses_include_security_headers(): void
    {
        $response = $this->getJson('/api/v1/platform/meta');

        $response->assertOk();
        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('X-Frame-Options', 'DENY');
        $response->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        $this->assertNotEmpty($response->headers->get('Content-Security-Policy'));
    }

    #[Test]
    public function login_is_rate_limited(): void
    {
        config(['security.rate_limits.auth.max_attempts' => 3]);

        for ($attempt = 0; $attempt < 3; $attempt++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => 'admin@bpms.local',
                'password' => 'wrong-password',
            ])->assertStatus(422);
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => 'admin@bpms.local',
            'password' => 'wrong-password',
        ])->assertStatus(429)
            ->assertJsonPath('error.code', 'RATE_LIMITED');
    }

    #[Test]
    public function one_account_hitting_the_limit_does_not_block_colleagues_on_the_same_network(): void
    {
        config(['security.rate_limits.auth.max_attempts' => 3]);

        for ($attempt = 0; $attempt < 4; $attempt++) {
            $this->postJson('/api/v1/auth/login', ['email' => 'admin@bpms.local', 'password' => 'wrong-password']);
        }

        $this->postJson('/api/v1/auth/login', ['email' => 'planner@bpms.local', 'password' => 'wrong-password'])
            ->assertStatus(422);
    }

    #[Test]
    public function verify_secrets_command_passes_in_local_environment(): void
    {
        $this->artisan('security:verify-secrets')
            ->assertSuccessful()
            ->expectsOutputToContain('Secret verification passed');
    }
}

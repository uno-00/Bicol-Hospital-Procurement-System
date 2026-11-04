<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\Supplier;
use App\Models\SupplierAccount;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Route as RouteFacade;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Procurement\ProcurementTestCase;

/**
 * Sweeps every API route (FR-SEC-001, FR-SEC-005): without a session only the
 * deliberately public endpoints answer; a supplier session never reaches a
 * staff route; a staff session never reaches a supplier route.
 */
final class RouteSecuritySweepTest extends ProcurementTestCase
{
    /** Endpoints meant to work without a session. */
    private const PUBLIC = [
        'GET /api/v1/platform/meta',
        'POST /api/v1/auth/login',
        'POST /api/v1/auth/password/forgot',
        'POST /api/v1/auth/password/reset',
        'POST /api/v1/supplier/auth/login',
        'POST /api/v1/supplier/register',
        'GET /api/v1/supplier/opportunities',
        'GET /api/v1/public/opportunities',
        'GET /api/v1/public/opportunities/{activity}',
        'POST /api/v1/supplier/email/verify',
        'POST /api/v1/supplier/password/forgot',
        'POST /api/v1/supplier/password/reset',
        'POST /api/v1/platform/commands/echo',
    ];

    /** @return list<array{method: string, uri: string, key: string, guard: ?string}> */
    private function routes(): array
    {
        $out = [];

        foreach (RouteFacade::getRoutes()->getRoutes() as $route) {
            /** @var Route $route */
            if (! str_starts_with($route->uri(), 'api/v1/')) {
                continue;
            }

            $guard = collect($route->gatherMiddleware())->first(fn ($m) => is_string($m) && str_starts_with($m, 'auth:'));

            foreach (array_diff($route->methods(), ['HEAD']) as $method) {
                $out[] = [
                    'method' => $method,
                    'uri' => '/'.preg_replace('/\{\w+\??\}/', '01ZZZZZZZZZZZZZZZZZZZZZZZZ', $route->uri()),
                    'key' => $method.' /'.$route->uri(),
                    'guard' => $guard === null ? null : substr($guard, 5),
                ];
            }
        }

        return $out;
    }

    #[Test]
    public function every_route_outside_the_public_list_requires_a_session(): void
    {
        $routes = $this->routes();
        $this->assertGreaterThan(150, count($routes));
        $unexpected = [];
        $checked = 0;

        foreach ($routes as $route) {
            if (in_array($route['key'], self::PUBLIC, true)) {
                $this->assertNull($route['guard'], $route['key'].' is listed public but has a guard.');

                continue;
            }

            if ($route['guard'] === null) {
                $unexpected[] = $route['key'].' has no authentication guard';

                continue;
            }

            $this->app['auth']->forgetGuards();
            $status = $this->json($route['method'], $route['uri'])->status();
            $checked++;

            if ($status !== 401) {
                $unexpected[] = $route['key'].' answered '.$status.' without a session';
            }
        }

        $this->assertSame([], $unexpected);
        $this->assertSame(count($routes) - count(self::PUBLIC), $checked, 'Every non-public route must have been requested.');
    }

    #[Test]
    public function a_supplier_session_never_reaches_staff_routes_and_staff_never_reach_supplier_routes(): void
    {
        $supplier = Supplier::query()->create(['legal_name' => 'Sweep Supplier', 'status' => 'approved', 'eligibility_status' => 'eligible']);
        $account = SupplierAccount::query()->create(['supplier_id' => $supplier->id, 'email' => 'sweep@example.test', 'password' => bcrypt('x-long-password'), 'auth_status' => 'active', 'email_verified_at' => now()]);
        $leaks = [];
        $checked = 0;

        foreach ($this->routes() as $route) {
            if ($route['guard'] === 'internal') {
                $this->app['auth']->forgetGuards();
                $this->actingAs($account, 'supplier');
                $status = $this->json($route['method'], $route['uri'])->status();
                $checked++;

                if (! in_array($status, [401, 403], true)) {
                    $leaks[] = 'supplier reached '.$route['key'].' ('.$status.')';
                }
            }

            if ($route['guard'] === 'supplier') {
                $this->app['auth']->forgetGuards();
                $this->actingAs($this->hope, 'internal');
                $status = $this->json($route['method'], $route['uri'])->status();

                if (! in_array($status, [401, 403], true)) {
                    $leaks[] = 'staff reached '.$route['key'].' ('.$status.')';
                }
            }
        }

        $this->assertSame([], $leaks);
        $this->assertGreaterThan(150, $checked);
    }
}

<?php

declare(strict_types=1);

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Route as RouteFacade;
use Illuminate\Support\Str;

/**
 * Writes docs/api/openapi.json from the live route table, so the API description
 * cannot drift from the code. Each operation records its guard, the
 * permission its route middleware requires, step-up, module and idempotency.
 * Commands also check permissions inside the services; those are named in
 * the service code, not here.
 */
final class GenerateOpenApiCommand extends Command
{
    protected $signature = 'api:openapi {--output=../docs/api/openapi.json : Where to write the document, relative to the backend}';

    protected $description = 'Generate the OpenAPI description of the BPMS API from the routes.';

    public function handle(): int
    {
        $paths = [];

        foreach (RouteFacade::getRoutes()->getRoutes() as $route) {
            /** @var Route $route */
            if (! str_starts_with($route->uri(), 'api/')) {
                continue;
            }

            $path = '/'.preg_replace('/\{(\w+)\?\}/', '{$1}', $route->uri());
            $middleware = $route->gatherMiddleware();
            $guard = collect($middleware)->first(fn ($m) => is_string($m) && str_starts_with($m, 'auth:'));
            $permission = collect($middleware)->first(fn ($m) => is_string($m) && str_starts_with($m, 'authorize:'));
            $stepUp = collect($middleware)->first(fn ($m) => is_string($m) && str_starts_with($m, 'stepup:'));
            $module = collect($middleware)->filter(fn ($m) => is_string($m) && str_starts_with($m, 'module.enabled:'))->map(fn ($m) => Str::after($m, 'module.enabled:'))->values()->all();
            preg_match_all('/\{(\w+)\??\}/', $route->uri(), $params);

            foreach (array_diff($route->methods(), ['HEAD']) as $method) {
                $action = Str::afterLast((string) $route->getActionName(), '\\');
                $paths[$path][strtolower($method)] = array_filter([
                    'operationId' => Str::camel(str_replace(['@', 'Controller'], ['_', ''], $action)).'_'.strtolower($method),
                    'summary' => $action,
                    'tags' => [Str::of($route->uri())->after('api/v1/')->before('/')->value()],
                    'parameters' => array_map(static fn (string $name): array => ['name' => $name, 'in' => 'path', 'required' => true, 'schema' => ['type' => 'string']], $params[1]),
                    'security' => $guard === null ? [] : [[Str::after($guard, 'auth:') === 'supplier' ? 'supplierSession' : 'staffSession' => []]],
                    'x-permission' => $permission === null ? null : Str::before(Str::after($permission, 'authorize:'), ','),
                    'x-step-up' => $stepUp === null ? null : true,
                    'x-modules' => $module === [] ? null : $module,
                    'x-if-match' => in_array($method, ['PATCH', 'PUT'], true) || str_contains($path, '/transitions/') ? 'record_version' : null,
                    'responses' => [
                        '200' => ['description' => 'Success: {"data": ...}'],
                        '401' => ['description' => 'Not signed in'],
                        '403' => ['description' => 'Permission, office scope, module or step-up refused'],
                        '409' => ['description' => 'Record version conflict (If-Match)'],
                        '422' => ['description' => 'Validation, gate or business rule refused: {"error": {"code", "message", "field_errors"}}'],
                    ],
                ], static fn ($value): bool => $value !== null && $value !== []);
            }
        }

        ksort($paths);
        $document = [
            'openapi' => '3.1.0',
            'info' => ['title' => 'BRHMC Procurement Management System API', 'version' => 'v1', 'description' => 'Generated from the route table by `php artisan api:openapi`. Do not edit by hand.'],
            'servers' => [['url' => '/']],
            'components' => ['securitySchemes' => [
                'staffSession' => ['type' => 'apiKey', 'in' => 'cookie', 'name' => (string) config('session.cookie')],
                'supplierSession' => ['type' => 'apiKey', 'in' => 'cookie', 'name' => (string) config('session.cookie')],
            ]],
            'paths' => $paths,
        ];

        $option = (string) $this->option('output');
        $output = preg_match('#^([a-zA-Z]:[\\\\/]|/)#', $option) === 1 ? $option : base_path($option);
        file_put_contents($output, json_encode($document, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n");
        $this->info(sprintf('Wrote %d paths to %s', count($paths), realpath($output) ?: $output));

        return self::SUCCESS;
    }
}

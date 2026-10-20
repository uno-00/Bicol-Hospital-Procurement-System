<?php

use App\Support\Api\ApiExceptionRenderer;
use App\Http\Middleware\ApplySecurityHeaders;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->api(prepend: [
            EncryptCookies::class,
            AddQueuedCookiesToResponse::class,
            StartSession::class,
        ], append: [
            ApplySecurityHeaders::class,
        ]);

        $middleware->alias([
            'idempotency' => \App\Http\Middleware\RequireIdempotencyKey::class,
            'idempotent' => \App\Http\Middleware\OptionalIdempotencyKey::class,
            'authorize' => \App\Http\Middleware\AuthorizePermission::class,
            'module.enabled' => \App\Http\Middleware\RequireModuleEnabled::class,
            'stepup' => \App\Http\Middleware\RequireStepUp::class,
            'guard.internal' => \App\Http\Middleware\EnsureInternalGuard::class,
            'guard.supplier' => \App\Http\Middleware\EnsureSupplierGuard::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $renderer = new ApiExceptionRenderer;

        $exceptions->render(function (Throwable $throwable, Request $request) use ($renderer) {
            return $renderer->render($throwable, $request);
        });
    })->create();

<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Audit\AuditEventController;
use App\Http\Controllers\Api\V1\CommandProbeController;
use App\Http\Controllers\Api\V1\Identity\AuthorizationProbeController;
use App\Http\Controllers\Api\V1\Identity\InternalAuthController;
use App\Http\Controllers\Api\V1\Identity\ModuleController;
use App\Http\Controllers\Api\V1\Identity\SupplierAuthController;
use App\Http\Controllers\Api\V1\PlatformController;
use App\Http\Controllers\Api\V1\UserController;
use App\Http\Controllers\Api\V1\Workflow\PlatformProbeController;
use App\Http\Middleware\AssignRequestId;
use App\Http\Middleware\RequireIdempotencyKey;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')
    ->middleware([AssignRequestId::class])
    ->group(function (): void {
        Route::get('/platform/meta', [PlatformController::class, 'meta']);

        Route::prefix('auth')->group(function (): void {
            Route::post('/login', [InternalAuthController::class, 'login']);
            Route::post('/logout', [InternalAuthController::class, 'logout'])->middleware('auth:internal');
            Route::get('/me', [InternalAuthController::class, 'me'])->middleware(['auth:internal', 'guard.internal']);
        });

        Route::prefix('supplier/auth')->group(function (): void {
            Route::post('/login', [SupplierAuthController::class, 'login']);
            Route::post('/logout', [SupplierAuthController::class, 'logout'])->middleware('auth:supplier');
            Route::get('/me', [SupplierAuthController::class, 'me'])->middleware(['auth:supplier', 'guard.supplier']);
        });

        Route::middleware(['auth:internal', 'guard.internal'])->group(function (): void {
            Route::get('/admin/modules', [ModuleController::class, 'index'])
                ->middleware('authorize:admin.module.view,admin');

            Route::get('/users', [UserController::class, 'index'])
                ->middleware(['authorize:identity.user.view,identity', 'module.enabled:identity']);

            Route::patch('/users/{user}', [UserController::class, 'update'])
                ->middleware(['authorize:identity.user.update,identity', 'module.enabled:identity']);

            Route::get('/platform/identity/scope-probe', [AuthorizationProbeController::class, 'scope'])
                ->middleware(['authorize:identity.user.view,identity', 'module.enabled:identity']);

            Route::post('/platform/identity/step-up-probe', [AuthorizationProbeController::class, 'stepUp'])
                ->middleware([
                    'authorize:identity.role.assign,identity',
                    'stepup:identity.role.assign',
                    'module.enabled:identity',
                ]);

            Route::get('/audit/events', [AuditEventController::class, 'index'])
                ->middleware(['authorize:audit.trail.view,audit', 'module.enabled:audit']);

            Route::post('/audit/export', [AuditEventController::class, 'export'])
                ->middleware([
                    'authorize:audit.trail.export,audit',
                    'stepup:audit.trail.export',
                    'module.enabled:audit',
                ]);

            Route::post('/platform/workflow/probes', [PlatformProbeController::class, 'store'])
                ->middleware(['authorize:workflow.probe.create,workflow', 'module.enabled:workflow']);

            Route::get('/platform/workflow/probes/{probe}', [PlatformProbeController::class, 'show'])
                ->middleware(['authorize:workflow.probe.view,workflow', 'module.enabled:workflow']);

            Route::post('/platform/workflow/probes/{probe}/transitions/{transition}', [PlatformProbeController::class, 'transition'])
                ->middleware(['module.enabled:workflow']);
        });

        Route::post('/platform/commands/echo', [CommandProbeController::class, 'echo'])
            ->middleware(RequireIdempotencyKey::class);
    });

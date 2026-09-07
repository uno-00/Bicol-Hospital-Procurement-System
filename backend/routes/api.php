<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\CommandProbeController;
use App\Http\Controllers\Api\V1\PlatformController;
use App\Http\Controllers\Api\V1\UserController;
use App\Http\Middleware\AssignRequestId;
use App\Http\Middleware\RequireIdempotencyKey;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')
    ->middleware([AssignRequestId::class])
    ->group(function (): void {
        Route::get('/platform/meta', [PlatformController::class, 'meta']);

        Route::post('/platform/commands/echo', [CommandProbeController::class, 'echo'])
            ->middleware(RequireIdempotencyKey::class);

        Route::get('/users', [UserController::class, 'index']);
        Route::patch('/users/{user}', [UserController::class, 'update']);
    });

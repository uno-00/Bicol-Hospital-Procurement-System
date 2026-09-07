<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class CommandProbeController extends Controller
{
    /**
     * Foundation-only command endpoint used to prove idempotency behaviour.
     * Not a procurement workflow.
     */
    public function echo(Request $request): JsonResponse
    {
        return ApiResponse::data([
            'received_at' => now()->toIso8601String(),
            'payload' => $request->all(),
            'idempotency_key' => $request->attributes->get('idempotency_key'),
        ], status: 201);
    }
}

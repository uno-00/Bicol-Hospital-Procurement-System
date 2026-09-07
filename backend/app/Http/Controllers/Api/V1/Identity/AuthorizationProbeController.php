<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Identity;

use App\Http\Controllers\Controller;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class AuthorizationProbeController extends Controller
{
    public function scope(Request $request): JsonResponse
    {
        return ApiResponse::data([
            'scope_office_id' => $request->query('scope_office_id'),
        ]);
    }

    public function stepUp(): JsonResponse
    {
        return ApiResponse::data(['step_up' => 'verified']);
    }
}

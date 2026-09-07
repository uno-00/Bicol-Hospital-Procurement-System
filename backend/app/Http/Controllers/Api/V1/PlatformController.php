<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;

final class PlatformController extends Controller
{
    public function meta(): JsonResponse
    {
        return ApiResponse::data([
            'name' => config('app.name'),
            'api_version' => 'v1',
            'environment' => app()->environment(),
        ]);
    }
}

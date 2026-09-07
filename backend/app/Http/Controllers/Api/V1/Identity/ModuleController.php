<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Identity;

use App\Http\Controllers\Controller;
use App\Models\Module;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;

final class ModuleController extends Controller
{
    public function index(): JsonResponse
    {
        $modules = Module::query()
            ->orderBy('code')
            ->get(['code', 'name', 'is_enabled']);

        return ApiResponse::data($modules);
    }
}

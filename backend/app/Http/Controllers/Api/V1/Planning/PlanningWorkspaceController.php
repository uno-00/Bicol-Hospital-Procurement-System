<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\PlanningWorkspaceQuery;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Every Phase 1 record the signed-in user may see, for the Phase 1 screens. */
final class PlanningWorkspaceController extends Controller
{
    public function show(Request $request, PlanningWorkspaceQuery $workspace): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return ApiResponse::data($workspace->for($user));
    }
}

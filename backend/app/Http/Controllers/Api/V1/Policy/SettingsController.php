<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Policy;

use App\Application\Policy\BrhmcSettingsService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Administration → BRHMC settings: the decisions the law leaves to BRHMC. */
final class SettingsController extends Controller
{
    /** Every signed-in person reads them: screens and printed forms follow them. */
    public function index(BrhmcSettingsService $settings): JsonResponse
    {
        return ApiResponse::data($settings->all());
    }

    public function update(string $code, Request $request, BrhmcSettingsService $settings): JsonResponse
    {
        $validated = $request->validate([
            'value' => ['required', 'array'],
            'basis' => ['required', 'string', 'max:255'],
            'effective_from' => ['required', 'date_format:Y-m-d'],
        ]);
        /** @var User $user */
        $user = $request->user();
        $settings->set($code, $validated['value'], $validated['basis'], $validated['effective_from'], $user, $request->attributes->get(AssignRequestId::ATTRIBUTE));

        return ApiResponse::data(['code' => $code]);
    }
}

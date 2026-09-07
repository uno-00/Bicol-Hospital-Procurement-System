<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Notification;

use App\Http\Controllers\Controller;
use App\Models\PlatformDeadlineProbe;
use App\Support\Api\ApiResponse;
use App\Support\Ulid;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PlatformDeadlineProbeController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = $request->user();

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'due_at' => ['required', 'date'],
            'assigned_to' => ['required', 'integer', 'exists:users,id'],
            'office_id' => ['nullable', 'integer', 'exists:offices,id'],
        ]);

        $probe = PlatformDeadlineProbe::query()->create([
            'id' => Ulid::generate()->toString(),
            'title' => $validated['title'],
            'due_at' => $validated['due_at'],
            'assigned_to' => $validated['assigned_to'],
            'office_id' => $validated['office_id'] ?? $user->office_id,
            'created_by' => $user->id,
        ]);

        return ApiResponse::data([
            'id' => $probe->id,
            'title' => $probe->title,
            'due_at' => $probe->due_at->toAtomString(),
            'assigned_to' => $probe->assigned_to,
        ], status: 201);
    }

    public function show(string $probe): JsonResponse
    {
        $record = PlatformDeadlineProbe::query()->findOrFail($probe);

        return ApiResponse::data([
            'id' => $record->id,
            'title' => $record->title,
            'due_at' => $record->due_at->toAtomString(),
            'assigned_to' => $record->assigned_to,
            'office_id' => $record->office_id,
        ]);
    }
}

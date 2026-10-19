<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\PlanningAttachmentService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\PlanningAttachment;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PlanningAttachmentController extends Controller
{
    public function approve(string $attachment, Request $request, PlanningAttachmentService $attachments): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $record = $attachments->approve(
            PlanningAttachment::query()->findOrFail($attachment),
            $user,
            $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return ApiResponse::data(['id' => $record->id, 'approved' => true]);
    }
}

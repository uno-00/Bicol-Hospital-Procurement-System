<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Notification;

use App\Application\Notification\InAppNotificationService;
use App\Http\Controllers\Controller;
use App\Models\NotificationDelivery;
use App\Models\NotificationRecord;
use App\Models\User;
use App\Support\Api\ApiResponse;
use App\Support\Api\Pagination\PageSpec;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class NotificationController extends Controller
{
    public function index(Request $request, InAppNotificationService $notifications): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $page = PageSpec::fromRequest($request, allowedSorts: [], allowedFilters: ['status']);

        $result = $notifications->listForUser(
            user: $user,
            page: $page->page,
            perPage: $page->perPage,
            status: $page->filters['status'] ?? null,
        );

        $lastPage = max(1, (int) ceil($result['total'] / $page->perPage));

        return ApiResponse::data(
            array_map(
                fn (NotificationRecord $notification): array => $this->payload($notification),
                $result['items'],
            ),
            $page->paginationMeta($result['total'], $lastPage),
        );
    }

    public function markRead(string $notification, Request $request, InAppNotificationService $notifications): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $record = NotificationRecord::query()->findOrFail($notification);

        return ApiResponse::data(
            $this->payload($notifications->markRead($record, $user)),
        );
    }

    /** @return array<string, mixed> */
    private function payload(NotificationRecord $notification): array
    {
        return [
            'id' => $notification->id,
            'event_type' => $notification->event_type,
            'title' => $notification->title,
            'body' => $notification->body,
            'action_path' => $notification->action_path,
            'status' => $notification->status,
            'entity_type' => $notification->entity_type,
            'entity_id' => $notification->entity_id,
            'read_at' => $notification->read_at?->toAtomString(),
            'created_at' => $notification->created_at?->toAtomString(),
        ];
    }
}

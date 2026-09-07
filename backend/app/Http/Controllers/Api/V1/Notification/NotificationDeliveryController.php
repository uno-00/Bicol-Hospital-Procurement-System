<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Notification;

use App\Http\Controllers\Controller;
use App\Models\NotificationDelivery;
use App\Support\Api\ApiResponse;
use App\Support\Api\Pagination\PageSpec;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class NotificationDeliveryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $page = PageSpec::fromRequest($request, allowedSorts: ['id', 'attempted_at'], allowedFilters: ['status', 'channel']);

        $query = NotificationDelivery::query()->orderByDesc('id');

        if (isset($page->filters['status'])) {
            $query->where('status', $page->filters['status']);
        }

        if (isset($page->filters['channel'])) {
            $query->where('channel', $page->filters['channel']);
        }

        $total = (clone $query)->count();
        $items = $query->forPage($page->page, $page->perPage)->get();
        $lastPage = max(1, (int) ceil($total / $page->perPage));

        return ApiResponse::data(
            $items->map(fn (NotificationDelivery $delivery): array => [
                'id' => $delivery->id,
                'notification_id' => $delivery->notification_id,
                'channel' => $delivery->channel,
                'status' => $delivery->status,
                'attempted_at' => $delivery->attempted_at?->toAtomString(),
                'provider_reference' => $delivery->provider_reference,
                'error_message' => $delivery->error_message,
            ])->all(),
            $page->paginationMeta($total, $lastPage),
        );
    }
}

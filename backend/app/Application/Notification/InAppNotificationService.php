<?php

declare(strict_types=1);

namespace App\Application\Notification;

use App\Models\NotificationRecord;
use App\Models\User;
use App\Support\Clock;

final class InAppNotificationService
{
    public function __construct(private readonly Clock $clock) {}

    /** @return array{items: list<NotificationRecord>, total: int} */
    public function listForUser(User $user, int $page, int $perPage, ?string $status = null): array
    {
        $query = NotificationRecord::query()
            ->where('recipient_type', 'internal_user')
            ->where('recipient_id', $user->id)
            ->orderByDesc('created_at');

        if ($status !== null) {
            $query->where('status', $status);
        }

        $total = (clone $query)->count();
        $items = $query
            ->forPage($page, $perPage)
            ->get()
            ->all();

        return ['items' => $items, 'total' => $total];
    }

    public function markRead(NotificationRecord $notification, User $user): NotificationRecord
    {
        if ($notification->recipient_type !== 'internal_user' || (int) $notification->recipient_id !== $user->id) {
            abort(404);
        }

        $notification->status = 'read';
        $notification->read_at = $this->clock->now();
        $notification->save();

        return $notification->fresh();
    }
}

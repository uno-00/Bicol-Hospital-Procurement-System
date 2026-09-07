<?php

declare(strict_types=1);

namespace App\Application\Notification;

use App\Models\NotificationEventMapping;
use App\Models\User;
use App\Models\UserRole;
use App\Support\Clock;
use Carbon\CarbonImmutable;

final class NotificationRecipientResolver
{
    public function __construct(private readonly Clock $clock) {}

    /** @return list<User> */
    public function resolve(string $recipientRule, ?int $officeId = null): array
    {
        if (str_starts_with($recipientRule, 'user:')) {
            $userId = (int) substr($recipientRule, 5);
            $user = User::query()->find($userId);

            return $user !== null ? [$user] : [];
        }

        if (str_starts_with($recipientRule, 'role:')) {
            $roleCode = substr($recipientRule, 5);
            $today = $this->clock->now()->format('Y-m-d');

            $userIds = UserRole::query()
                ->whereHas('role', fn ($query) => $query->where('code', $roleCode))
                ->where('effective_from', '<=', $today)
                ->where(function ($query) use ($today): void {
                    $query->whereNull('effective_to')
                        ->orWhere('effective_to', '>=', $today);
                })
                ->pluck('user_id');

            $query = User::query()->whereIn('id', $userIds);

            return $query->get()->all();
        }

        return [];
    }
}

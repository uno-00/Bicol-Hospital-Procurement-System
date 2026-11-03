<?php

declare(strict_types=1);

namespace App\Application\Notification;

use App\Application\Identity\OfficeScopeChecker;
use App\Models\NotificationEventMapping;
use App\Models\User;
use App\Models\UserRole;
use App\Support\Clock;
use Carbon\CarbonImmutable;

final class NotificationRecipientResolver
{
    public function __construct(
        private readonly Clock $clock,
        private readonly OfficeScopeChecker $scope,
    ) {}

    /** @return list<User> */
    public function resolve(string $recipientRule, ?int $officeId = null): array
    {
        // Several rules may be combined with commas, e.g. "role:end_user,role:project_proponent".
        if (str_contains($recipientRule, ',')) {
            $users = [];

            foreach (array_filter(array_map('trim', explode(',', $recipientRule))) as $rule) {
                foreach ($this->resolve($rule, $officeId) as $user) {
                    $users[$user->id] = $user;
                }
            }

            return array_values($users);
        }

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
                ->whereNull('ended_at')
                ->where('effective_from', '<=', $today)
                ->where(function ($query) use ($today): void {
                    $query->whereNull('effective_to')
                        ->orWhere('effective_to', '>=', $today);
                })
                ->pluck('user_id');

            $users = User::query()->whereIn('id', $userIds)->get();

            // A role rule reaches only the holders whose office scope covers the record,
            // so one department never receives notices about another department's records.
            if ($officeId !== null) {
                $users = $users->filter(fn (User $user): bool => $this->scope->allows($user, $officeId));
            }

            return $users->values()->all();
        }

        return [];
    }
}

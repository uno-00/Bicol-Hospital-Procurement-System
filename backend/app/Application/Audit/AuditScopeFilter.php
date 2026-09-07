<?php

declare(strict_types=1);

namespace App\Application\Audit;

use App\Application\Identity\OfficeScopeChecker;
use App\Domain\Identity\OfficeScopeType;
use App\Models\AuditEvent;
use App\Models\Office;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Support\Clock;
use Illuminate\Database\Eloquent\Builder;

final class AuditScopeFilter
{
    public function __construct(
        private readonly Clock $clock,
        private readonly OfficeScopeChecker $officeScopeChecker,
    ) {}

    public function apply(Builder $query, User $user): void
    {
        $allowedOfficeIds = $this->allowedOfficeIds($user);

        $query->where(function (Builder $builder) use ($allowedOfficeIds): void {
            $builder->whereNull('office_id');

            if ($allowedOfficeIds === null) {
                return;
            }

            if ($allowedOfficeIds !== []) {
                $builder->orWhereIn('office_id', $allowedOfficeIds);
            }
        });
    }

    /** @return list<int>|null Null means agency-wide access to all office-scoped events. */
    public function allowedOfficeIds(User $user): ?array
    {
        $today = $this->clock->now()->format('Y-m-d');

        /** @var \Illuminate\Support\Collection<int, UserOfficeScope> $scopes */
        $scopes = $user->officeScopes()
            ->where('effective_from', '<=', $today)
            ->where(function ($query) use ($today): void {
                $query->whereNull('effective_to')->orWhere('effective_to', '>=', $today);
            })
            ->get();

        if ($scopes->isEmpty()) {
            return [];
        }

        if ($scopes->contains(fn (UserOfficeScope $scope): bool => $scope->scope_type === OfficeScopeType::AgencyWide)) {
            return null;
        }

        $officeIds = [];

        foreach ($scopes as $scope) {
            match ($scope->scope_type) {
                OfficeScopeType::OwnOffice => $user->office_id !== null ? $officeIds[] = $user->office_id : null,
                OfficeScopeType::ExplicitList => $scope->office_id !== null ? $officeIds[] = $scope->office_id : null,
                OfficeScopeType::OwnAndDescendants => $officeIds = array_merge(
                    $officeIds,
                    $this->officeAndDescendantIds($user->office_id),
                ),
                OfficeScopeType::AgencyWide => null,
            };
        }

        return array_values(array_unique($officeIds));
    }

    public function canViewEvent(User $user, AuditEvent $event): bool
    {
        if ($event->office_id === null) {
            return true;
        }

        return $this->officeScopeChecker->allows($user, $event->office_id);
    }

    /** @return list<int> */
    private function officeAndDescendantIds(?int $rootOfficeId): array
    {
        if ($rootOfficeId === null) {
            return [];
        }

        $ids = [$rootOfficeId];
        $queue = [$rootOfficeId];

        while ($queue !== []) {
            $current = array_shift($queue);
            $children = Office::query()->where('parent_id', $current)->pluck('id');

            foreach ($children as $childId) {
                $ids[] = $childId;
                $queue[] = $childId;
            }
        }

        return $ids;
    }
}

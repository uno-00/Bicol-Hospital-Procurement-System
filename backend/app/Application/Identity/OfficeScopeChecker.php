<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Domain\Identity\OfficeScopeType;
use App\Models\Office;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Support\Clock;
use Illuminate\Support\Collection;

final class OfficeScopeChecker
{
    public function __construct(private readonly Clock $clock) {}

    public function allows(User $user, ?int $officeId): bool
    {
        if ($officeId === null) {
            return true;
        }

        /** @var Collection<int, UserOfficeScope> $scopes */
        $scopes = $this->activeScopes($user);

        if ($scopes->isEmpty()) {
            return false;
        }

        foreach ($scopes as $scope) {
            if ($this->scopeAllows($user, $scope, $officeId)) {
                return true;
            }
        }

        return false;
    }

    /** @return Collection<int, UserOfficeScope> */
    private function activeScopes(User $user): Collection
    {
        $today = $this->clock->now()->format('Y-m-d');

        return $user->officeScopes()
            ->where('effective_from', '<=', $today)
            ->where(function ($query) use ($today): void {
                $query->whereNull('effective_to')->orWhere('effective_to', '>=', $today);
            })
            ->get();
    }

    private function scopeAllows(User $user, UserOfficeScope $scope, int $officeId): bool
    {
        return match ($scope->scope_type) {
            OfficeScopeType::AgencyWide => true,
            OfficeScopeType::OwnOffice => $user->office_id === $officeId,
            OfficeScopeType::OwnAndDescendants => $this->isSameOfficeOrDescendant($user->office_id, $officeId),
            OfficeScopeType::ExplicitList => $scope->office_id === $officeId,
        };
    }

    private function isSameOfficeOrDescendant(?int $rootOfficeId, int $targetOfficeId): bool
    {
        if ($rootOfficeId === null) {
            return false;
        }

        if ($rootOfficeId === $targetOfficeId) {
            return true;
        }

        $office = Office::query()->find($targetOfficeId);

        while ($office !== null && $office->parent_id !== null) {
            if ($office->parent_id === $rootOfficeId) {
                return true;
            }

            $office = $office->parent;
        }

        return false;
    }
}

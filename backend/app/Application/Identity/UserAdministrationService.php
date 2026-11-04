<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use App\Domain\Identity\AuthStatus;
use App\Domain\Identity\OfficeScopeType;
use App\Models\Office;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Exceptions\ForbiddenApiException;
use App\Support\Clock;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Staff account administration: create an account, change its details and office scope,
 * lock, disable or reactivate it, and assign or end its roles. Every change is checked
 * against the actor's permission and office scope, runs in one transaction, and writes an
 * audit event. Nobody changes their own roles or status, a platform administrator account
 * never holds procurement roles (docs/07 §6), and nothing is deleted: an ended role keeps
 * its row with who ended it and why.
 */
final class UserAdministrationService
{
    /** The status actions and the status each one leads to, from the statuses it may start in. */
    private const STATUS_ACTIONS = [
        'lock' => ['to' => AuthStatus::Locked, 'from' => [AuthStatus::Active]],
        'unlock' => ['to' => AuthStatus::Active, 'from' => [AuthStatus::Locked]],
        'disable' => ['to' => AuthStatus::Disabled, 'from' => [AuthStatus::Active, AuthStatus::Locked, AuthStatus::Pending]],
        'reactivate' => ['to' => AuthStatus::Active, 'from' => [AuthStatus::Disabled]],
    ];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $audit,
        private readonly Clock $clock,
    ) {}

    /**
     * Creates an active account with a one-time password, returned once for the administrator to
     * hand over. BPMS keeps only its hash.
     *
     * @param  array{name: string, email: string, office_code: string, scope: string, employee_number?: ?string, position?: ?string, phone?: ?string}  $data
     * @return array{user: User, temporary_password: string}
     */
    public function create(array $data, User $actor, ?string $requestId): array
    {
        $office = $this->office($data['office_code']);
        $this->authorization->authorize($actor, 'identity.user.create', $office->id, 'identity');
        $this->authorization->authorize($actor, 'identity.scope.assign', $office->id, 'identity');
        $email = Str::lower(trim($data['email']));

        if (User::query()->where('email', $email)->exists()) {
            throw new BusinessValidationException('EMAIL_TAKEN', 'An account with this email already exists.', ['email' => ['Use another email.']]);
        }

        $password = Str::password(16, symbols: false);

        return DB::transaction(function () use ($data, $office, $email, $password, $actor, $requestId): array {
            $user = User::query()->create(['name' => trim($data['name']), 'email' => $email, 'password' => Hash::make($password), 'office_id' => $office->id, 'auth_status' => AuthStatus::Active]);
            $user->forceFill([
                'employee_number' => $data['employee_number'] ?? null,
                'position' => $data['position'] ?? null,
                'phone' => $data['phone'] ?? null,
                'created_by' => $actor->id,
                'status_changed_at' => $this->clock->now(),
                'must_change_password' => true,
            ])->save();
            $this->setScope($user, $data['scope'], $office);
            $this->record($actor, 'identity.user.created', $user, null, $this->snapshot($user), null, $requestId);

            return ['user' => $user->refresh(), 'temporary_password' => $password];
        });
    }

    /** @param  array{name?: string, employee_number?: ?string, position?: ?string, phone?: ?string, office_code?: string, scope?: string}  $data */
    public function update(User $user, array $data, User $actor, ?string $ifMatch, ?string $requestId): User
    {
        $this->authorization->authorize($actor, 'identity.user.update', $user->office_id, 'identity');
        OptimisticLock::assertMatch((int) $user->record_version, $ifMatch);
        $office = isset($data['office_code']) ? $this->office($data['office_code']) : null;

        if ($office !== null || isset($data['scope'])) {
            $this->authorization->authorize($actor, 'identity.scope.assign', ($office ?? $user->office)?->id, 'identity');
        }

        return DB::transaction(function () use ($user, $data, $office, $actor, $requestId): User {
            $before = $this->snapshot($user);
            $user->forceFill(array_intersect_key($data, array_flip(['name', 'employee_number', 'position', 'phone'])));

            if ($office !== null) {
                $user->office_id = $office->id;
            }

            $user->record_version = (int) $user->record_version + 1;
            $user->save();

            if ($office !== null || isset($data['scope'])) {
                $this->setScope($user, $data['scope'] ?? $this->scopeOf($user), $office ?? $user->office);
            }

            $this->record($actor, 'identity.user.updated', $user, $before, $this->snapshot($user->refresh()), null, $requestId);

            return $user;
        });
    }

    public function changeStatus(User $user, string $action, string $reason, User $actor, ?string $ifMatch, ?string $requestId): User
    {
        $rule = self::STATUS_ACTIONS[$action] ?? throw new BusinessValidationException('STATUS_ACTION_UNKNOWN', 'Unknown account action.', ['action' => array_keys(self::STATUS_ACTIONS)]);
        // Locking and disabling stop someone working; unlocking and re-enabling restore an account.
        $this->authorization->authorize($actor, in_array($action, ['lock', 'disable'], true) ? 'identity.user.disable' : 'identity.user.update', $user->office_id, 'identity');
        $this->refuseSelf($user, $actor, 'lock, disable or reactivate');

        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'Give the reason for this change.', ['reason' => ['Required.']]);
        }

        OptimisticLock::assertMatch((int) $user->record_version, $ifMatch);

        return DB::transaction(function () use ($user, $action, $rule, $reason, $actor, $requestId): User {
            $locked = User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();

            if (! in_array($locked->auth_status, $rule['from'], true)) {
                throw new BusinessValidationException('INVALID_TRANSITION', sprintf('An account that is %s cannot be %s.', $locked->auth_status?->value, ['lock' => 'locked', 'unlock' => 'unlocked', 'disable' => 'disabled', 'reactivate' => 'reactivated'][$action]), ['status' => [$locked->auth_status?->value]]);
            }

            $before = ['auth_status' => $locked->auth_status?->value];
            $locked->forceFill(['auth_status' => $rule['to'], 'status_reason' => trim($reason), 'status_changed_at' => $this->clock->now(), 'record_version' => (int) $locked->record_version + 1])->save();
            $this->record($actor, 'identity.user.'.$action, $locked, $before, ['auth_status' => $rule['to']->value], trim($reason), $requestId);

            return $locked;
        });
    }

    /** Issues a new one-time password, returned once; the person must change it at the next sign-in. */
    public function resetPassword(User $user, User $actor, ?string $requestId): string
    {
        $this->authorization->authorize($actor, 'identity.user.update', $user->office_id, 'identity');
        $this->refuseSelf($user, $actor, 'reset the password of');
        $password = Str::password(16, symbols: false);

        DB::transaction(function () use ($user, $password, $actor, $requestId): void {
            $user->forceFill(['password' => Hash::make($password), 'must_change_password' => true, 'record_version' => (int) $user->record_version + 1])->save();
            $this->record($actor, 'identity.user.password_reset', $user, null, ['must_change_password' => true], null, $requestId);
        });

        return $password;
    }

    /** The person's own change: the current password, then a new one of at least 12 characters. */
    public function changeOwnPassword(User $user, string $current, string $new, ?string $requestId): void
    {
        if (! Hash::check($current, $user->password)) {
            throw new BusinessValidationException('PASSWORD_INCORRECT', 'The current password is incorrect.', ['current_password' => ['Incorrect.']]);
        }

        if (mb_strlen($new) < 12 || $new === $current) {
            throw new BusinessValidationException('PASSWORD_WEAK', 'Choose a new password of at least 12 characters, different from the current one.', ['new_password' => ['At least 12 characters, not the current one.']]);
        }

        DB::transaction(function () use ($user, $new, $requestId): void {
            $user->forceFill(['password' => Hash::make($new), 'must_change_password' => false, 'record_version' => (int) $user->record_version + 1])->save();
            $this->record($user, 'identity.user.password_changed', $user, null, ['must_change_password' => false], null, $requestId);
        });
    }

    public function assignRole(User $user, string $roleCode, string $effectiveFrom, ?string $effectiveTo, string $basis, User $actor, ?string $requestId): UserRole
    {
        $this->authorization->authorize($actor, 'identity.role.assign', $user->office_id, 'identity');
        $this->refuseSelf($user, $actor, 'change the roles of');
        $role = Role::query()->where('code', $roleCode)->where('status', 'active')->first()
            ?? throw new BusinessValidationException('ROLE_UNKNOWN', 'This role does not exist or is not active.', ['role_code' => ['Choose an active role.']]);

        if (trim($basis) === '') {
            throw new BusinessValidationException('BASIS_REQUIRED', 'Give the appointment or office order the role rests on.', ['basis' => ['Required.']]);
        }

        if ($effectiveTo !== null && $effectiveTo < $effectiveFrom) {
            throw new BusinessValidationException('DATES_INVALID', 'The end date is before the start date.', ['effective_to' => ['On or after the start date.']]);
        }

        return DB::transaction(function () use ($user, $role, $effectiveFrom, $effectiveTo, $basis, $actor, $requestId): UserRole {
            $current = $this->openAssignments($user)->lockForUpdate()->with('role')->get();

            if ($current->contains(fn (UserRole $row): bool => $row->role_id === $role->id)) {
                throw new BusinessValidationException('ROLE_ALREADY_HELD', 'The account already holds this role.', ['role_code' => ['Already assigned.']]);
            }

            if ($current->contains(fn (UserRole $row): bool => (bool) $row->role?->is_platform_admin !== (bool) $role->is_platform_admin)) {
                throw new BusinessValidationException('PLATFORM_ADMIN_SEPARATION', 'A platform administrator account cannot also hold procurement roles. Use a separate account.', ['role_code' => ['Separate the administrator and procurement accounts.']]);
            }

            $assignment = UserRole::query()->create(['user_id' => $user->id, 'role_id' => $role->id, 'effective_from' => $effectiveFrom, 'effective_to' => $effectiveTo]);
            $assignment->forceFill(['basis' => trim($basis), 'assigned_by' => $actor->id])->save();
            $this->record($actor, 'identity.role.assigned', $user, null, ['role_code' => $role->code, 'effective_from' => $effectiveFrom, 'effective_to' => $effectiveTo, 'basis' => trim($basis)], null, $requestId);

            return $assignment;
        });
    }

    /** Ends an assignment today, or cancels one that has not started; the row stays. */
    public function endRole(User $user, UserRole $assignment, string $reason, User $actor, ?string $requestId): UserRole
    {
        $this->authorization->authorize($actor, 'identity.role.assign', $user->office_id, 'identity');
        $this->refuseSelf($user, $actor, 'change the roles of');

        if ($assignment->user_id !== $user->id) {
            throw new ForbiddenApiException('ASSIGNMENT_MISMATCH', 'This assignment belongs to another account.');
        }

        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'Give the reason for ending the role.', ['reason' => ['Required.']]);
        }

        return DB::transaction(function () use ($user, $assignment, $reason, $actor, $requestId): UserRole {
            $row = UserRole::query()->whereKey($assignment->id)->lockForUpdate()->firstOrFail();
            $today = $this->clock->now()->format('Y-m-d');

            if ($row->ended_at !== null || ($row->effective_to !== null && $row->effective_to->format('Y-m-d') < $today)) {
                throw new BusinessValidationException('ROLE_ALREADY_ENDED', 'This role assignment has already ended.', ['assignment' => ['Ended.']]);
            }

            $scheduled = $row->effective_from->format('Y-m-d') > $today;
            $row->forceFill([
                'effective_to' => $scheduled ? $row->effective_from->format('Y-m-d') : $today,
                'ended_by' => $actor->id,
                'ended_at' => $this->clock->now(),
                'end_reason' => trim($reason),
            ])->save();
            $code = Role::query()->whereKey($row->role_id)->value('code');
            $this->record($actor, 'identity.role.ended', $user, ['role_code' => $code], ['role_code' => $code, 'effective_to' => $row->effective_to?->format('Y-m-d'), 'cancelled' => $scheduled], trim($reason), $requestId);

            return $row;
        });
    }

    /** The open (not ended) assignments of an account. */
    private function openAssignments(User $user)
    {
        $today = $this->clock->now()->format('Y-m-d');

        return UserRole::query()->where('user_id', $user->id)->whereNull('ended_at')
            ->where(fn ($query) => $query->whereNull('effective_to')->orWhereDate('effective_to', '>=', $today));
    }

    private function refuseSelf(User $user, User $actor, string $what): void
    {
        if ($user->id === $actor->id) {
            throw new ForbiddenApiException('SELF_ADMINISTRATION', "You cannot {$what} your own account. Another administrator must do it.");
        }
    }

    private function office(string $code): Office
    {
        return Office::query()->where('code', $code)->where('status', 'active')->first()
            ?? throw new BusinessValidationException('OFFICE_UNKNOWN', 'This office does not exist or is not active.', ['office_code' => ['Choose an active office.']]);
    }

    /** Ends the current scope and records the new one, from today. */
    private function setScope(User $user, string $scope, ?Office $office): void
    {
        $type = OfficeScopeType::tryFrom($scope);

        if ($type === null || $type === OfficeScopeType::ExplicitList) {
            throw new BusinessValidationException('SCOPE_UNKNOWN', 'Choose own office, own office and below, or agency-wide.', ['scope' => ['own_office', 'own_and_descendants', 'agency_wide']]);
        }

        $today = $this->clock->now()->format('Y-m-d');
        $yesterday = $this->clock->now()->modify('-1 day')->format('Y-m-d');

        foreach (UserOfficeScope::query()->where('user_id', $user->id)->whereNull('effective_to')->get() as $current) {
            if ($current->effective_from->format('Y-m-d') >= $today) {
                $current->forceFill(['effective_to' => $current->effective_from->format('Y-m-d')])->save();
            } else {
                $current->forceFill(['effective_to' => $yesterday])->save();
            }
        }

        UserOfficeScope::query()->create(['user_id' => $user->id, 'office_id' => $type === OfficeScopeType::AgencyWide ? null : $office?->id, 'scope_type' => $type->value, 'effective_from' => $today, 'effective_to' => null]);
    }

    public function scopeOf(User $user): string
    {
        $today = $this->clock->now()->format('Y-m-d');

        return (string) (UserOfficeScope::query()->where('user_id', $user->id)->whereDate('effective_from', '<=', $today)
            ->where(fn ($query) => $query->whereNull('effective_to')->orWhere('effective_to', '>=', $today))
            ->orderByDesc('id')->first()?->scope_type?->value ?? OfficeScopeType::OwnOffice->value);
    }

    /** @return array<string, mixed> */
    private function snapshot(User $user): array
    {
        return [
            'name' => $user->name, 'email' => $user->email, 'employee_number' => $user->employee_number, 'position' => $user->position,
            'phone' => $user->phone, 'office_id' => $user->office_id, 'scope' => $this->scopeOf($user), 'auth_status' => $user->auth_status?->value,
        ];
    }

    /**
     * @param  array<string, mixed>|null  $before
     * @param  array<string, mixed>|null  $after
     */
    private function record(User $actor, string $action, User $user, ?array $before, ?array $after, ?string $reason, ?string $requestId): void
    {
        $this->audit->record(new AuditRecord('internal_user', (string) $actor->id, $action, 'user', (string) $user->id, $user->office_id, $before, $after, $reason, $requestId));
    }
}

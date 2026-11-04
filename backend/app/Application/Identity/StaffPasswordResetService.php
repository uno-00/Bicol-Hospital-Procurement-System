<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use App\Mail\SupplierAccountMail;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * A staff member who forgot their password asks for a code by email and sets a new password with it.
 * The answer to a request never says whether the email exists; a code is single-use, lasts one hour,
 * and only its hash is stored. A disabled or locked account gets no code.
 */
final class StaffPasswordResetService
{
    private const LIFETIME_MINUTES = 60;

    public function __construct(
        private readonly AuditEventRecorder $audit,
        private readonly Clock $clock,
    ) {}

    public function request(string $email, ?string $requestId): void
    {
        $user = User::query()->where('email', mb_strtolower(trim($email)))->first();

        if ($user === null || ! $user->isAuthenticatable()) {
            return;
        }

        $token = Str::random(48);
        DB::table('staff_password_tokens')->insert([
            'user_id' => $user->id, 'token_hash' => hash('sha256', $token),
            'expires_at' => CarbonImmutable::instance($this->clock->now())->addMinutes(self::LIFETIME_MINUTES), 'created_at' => $this->clock->now(), 'updated_at' => $this->clock->now(),
        ]);
        Mail::to($user->email)->send(new SupplierAccountMail('Reset your BPMS password', 'Use this code to set a new password. It expires in one hour: '.$token, $token));
        $this->record($user, 'identity.user.reset_requested', $requestId);
    }

    public function reset(string $token, string $password, ?string $requestId): void
    {
        if (mb_strlen($password) < 12) {
            throw new BusinessValidationException('PASSWORD_WEAK', 'Choose a password of at least 12 characters.', ['password' => ['At least 12 characters.']]);
        }

        DB::transaction(function () use ($token, $password, $requestId): void {
            $now = CarbonImmutable::instance($this->clock->now());
            $row = DB::table('staff_password_tokens')->where('token_hash', hash('sha256', $token))->lockForUpdate()->first();

            if ($row === null || $row->used_at !== null || CarbonImmutable::parse($row->expires_at)->lessThan($now)) {
                throw new BusinessValidationException('TOKEN_INVALID', 'This code is not valid or has expired. Ask for a new one.', ['token' => ['Invalid or expired.']]);
            }

            $user = User::query()->whereKey($row->user_id)->lockForUpdate()->firstOrFail();
            $user->forceFill(['password' => Hash::make($password), 'must_change_password' => false, 'record_version' => (int) $user->record_version + 1])->save();
            $user->setRememberToken(Str::random(60));
            $user->save();

            // Every outstanding code stops working, and open sessions end.
            DB::table('staff_password_tokens')->where('user_id', $user->id)->whereNull('used_at')->update(['used_at' => $now, 'updated_at' => $now]);
            DB::table('sessions')->where('user_id', $user->id)->delete();
            $this->record($user, 'identity.user.password_reset_by_code', $requestId);
        });
    }

    private function record(User $user, string $action, ?string $requestId): void
    {
        $this->audit->record(new AuditRecord('internal_user', (string) $user->id, $action, 'user', (string) $user->id, $user->office_id, null, null, null, $requestId));
    }
}

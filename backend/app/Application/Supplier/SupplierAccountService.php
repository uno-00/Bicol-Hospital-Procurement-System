<?php

declare(strict_types=1);

namespace App\Application\Supplier;

use App\Application\Procurement\ProcurementRecords;
use App\Mail\SupplierAccountMail;
use App\Models\SupplierAccount;
use App\Models\SupplierAccountToken;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Supplier account email verification and password reset. Tokens are random,
 * single-use, short-lived, and stored only as SHA-256 hashes; the plain token
 * exists only in the email. A reset request never reveals whether an email
 * is registered. Which channels BRHMC approves is open item 21; the mailer
 * is whatever MAIL_MAILER configures.
 */
final class SupplierAccountService
{
    public const VERIFY = 'verify_email';

    public const RESET = 'reset_password';

    private const LIFETIME_MINUTES = [self::VERIFY => 1440, self::RESET => 60];

    public function __construct(
        private readonly ProcurementRecords $records,
        private readonly Clock $clock,
    ) {}

    public function sendVerification(SupplierAccount $account, ?string $requestId): void
    {
        if ($account->email_verified_at !== null) {
            return;
        }

        $token = $this->issue($account, self::VERIFY);
        Mail::to($account->email)->send(new SupplierAccountMail('Verify your BPMS supplier account email', 'Use this code to verify your email address: '.$token, $token));
        $this->records->audit($account, 'supplier.account.verification_sent', 'supplier_account', (string) $account->id, null, null, ['email' => $account->email], null, $requestId);
    }

    public function verify(string $token, ?string $requestId): SupplierAccount
    {
        return DB::transaction(function () use ($token, $requestId): SupplierAccount {
            $row = $this->consume($token, self::VERIFY);
            $account = SupplierAccount::query()->whereKey($row->supplier_account_id)->lockForUpdate()->firstOrFail();
            $account->email_verified_at = $this->clock->now();
            $account->save();
            $this->records->audit($account, 'supplier.account.email_verified', 'supplier_account', (string) $account->id, null, null, ['email' => $account->email], null, $requestId);

            return $account;
        });
    }

    /** Always succeeds from the caller's point of view, so it cannot be used to find accounts. */
    public function requestReset(string $email, ?string $requestId): void
    {
        $account = SupplierAccount::query()->where('email', mb_strtolower(trim($email)))->first();

        if ($account === null) {
            return;
        }

        $token = $this->issue($account, self::RESET);
        Mail::to($account->email)->send(new SupplierAccountMail('Reset your BPMS supplier password', 'Use this code to set a new password. It expires in one hour: '.$token, $token));
        $this->records->audit($account, 'supplier.account.reset_requested', 'supplier_account', (string) $account->id, null, null, [], null, $requestId);
    }

    public function reset(string $token, string $password, ?string $requestId): void
    {
        DB::transaction(function () use ($token, $password, $requestId): void {
            $row = $this->consume($token, self::RESET);
            $account = SupplierAccount::query()->whereKey($row->supplier_account_id)->lockForUpdate()->firstOrFail();
            $account->password = Hash::make($password);
            $account->setRememberToken(Str::random(60));
            $account->save();

            // Any other outstanding reset code stops working too.
            SupplierAccountToken::query()->where('supplier_account_id', $account->id)->where('purpose', self::RESET)->whereNull('used_at')->update(['used_at' => $this->clock->now()]);
            DB::table('sessions')->where('supplier_account_id', $account->id)->delete();

            $this->records->audit($account, 'supplier.account.password_reset', 'supplier_account', (string) $account->id, null, null, [], null, $requestId);
        });
    }

    private function issue(SupplierAccount $account, string $purpose): string
    {
        $token = Str::random(48);

        SupplierAccountToken::query()->create([
            'supplier_account_id' => $account->id,
            'purpose' => $purpose,
            'token_hash' => hash('sha256', $token),
            'expires_at' => CarbonImmutable::instance($this->clock->now())->addMinutes(self::LIFETIME_MINUTES[$purpose]),
        ]);

        return $token;
    }

    private function consume(string $token, string $purpose): SupplierAccountToken
    {
        $row = SupplierAccountToken::query()->where('token_hash', hash('sha256', $token))->where('purpose', $purpose)->lockForUpdate()->first();

        if ($row === null || $row->used_at !== null || CarbonImmutable::parse($row->expires_at)->lessThan(CarbonImmutable::instance($this->clock->now()))) {
            throw new BusinessValidationException('TOKEN_INVALID', 'This code is not valid or has expired. Request a new one.', ['token' => ['Invalid or expired.']]);
        }

        $row->used_at = $this->clock->now();
        $row->save();

        return $row;
    }
}

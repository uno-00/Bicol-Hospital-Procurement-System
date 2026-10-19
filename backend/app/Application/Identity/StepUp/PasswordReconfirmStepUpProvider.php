<?php

declare(strict_types=1);

namespace App\Application\Identity\StepUp;

use App\Models\User;
use App\Support\Clock;
use Illuminate\Http\Request;

/**
 * Interim step-up for development and acceptance testing: the user re-enters
 * their password, which counts for a short window. It is not the BRHMC
 * mechanism (ADR-013 leaves TOTP, WebAuthn or agency SSO open) and is never
 * enabled in production.
 */
final class PasswordReconfirmStepUpProvider implements StepUpAuthProvider
{
    public const SESSION_KEY = 'step_up.verified';

    public function __construct(
        private readonly Clock $clock,
        private readonly int $ttlSeconds,
        private readonly bool $production,
    ) {}

    public function isEnabled(): bool
    {
        return ! $this->production;
    }

    public function isVerified(Request $request): bool
    {
        if (! $this->isEnabled() || ! $request->hasSession()) {
            return false;
        }

        $user = $request->user();
        $stamp = $request->session()->get(self::SESSION_KEY);

        if (! $user instanceof User || ! is_array($stamp) || ($stamp['user_id'] ?? null) !== $user->id) {
            return false;
        }

        return $this->clock->now()->getTimestamp() - (int) $stamp['at'] <= $this->ttlSeconds;
    }

    public function markVerified(Request $request, User $user): void
    {
        $request->session()->put(self::SESSION_KEY, ['user_id' => $user->id, 'at' => $this->clock->now()->getTimestamp()]);
    }
}

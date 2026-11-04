<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Identity;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\PermissionResolver;
use App\Application\Identity\StepUp\PasswordReconfirmStepUpProvider;
use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Domain\Audit\AuditRecord;
use Illuminate\Support\Facades\Hash;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Api\ApiResponse;
use App\Support\Api\Exceptions\ForbiddenApiException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

final class InternalAuthController extends Controller
{
    public function forgotPassword(Request $request, \App\Application\Identity\StaffPasswordResetService $resets): JsonResponse
    {
        $validated = $request->validate(['email' => ['required', 'email', 'max:255']]);
        $resets->request($validated['email'], $request->attributes->get(\App\Http\Middleware\AssignRequestId::ATTRIBUTE));

        // The same answer whether or not the email belongs to an account.
        return ApiResponse::data(['message' => 'If the email belongs to an active account, a reset code has been sent.'], status: 202);
    }

    public function resetPassword(Request $request, \App\Application\Identity\StaffPasswordResetService $resets): JsonResponse
    {
        $validated = $request->validate(['token' => ['required', 'string', 'max:128'], 'password' => ['required', 'string', 'max:255']]);
        $resets->reset($validated['token'], $validated['password'], $request->attributes->get(\App\Http\Middleware\AssignRequestId::ATTRIBUTE));

        return ApiResponse::data(['password_reset' => true]);
    }

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::guard('internal')->attempt($credentials)) {
            throw ValidationException::withMessages([
                'email' => ['These credentials do not match our records.'],
            ]);
        }

        /** @var User $user */
        $user = Auth::guard('internal')->user();

        if (! $user->isAuthenticatable()) {
            Auth::guard('internal')->logout();

            throw new ForbiddenApiException('ACCOUNT_INACTIVE', 'This account is not active.');
        }

        $request->session()->regenerate();

        return ApiResponse::data($this->sessionPayload($user));
    }

    /**
     * Step-up re-authentication by password, for the interim provider only
     * (ADR-013). Refused when another provider, or none, is configured.
     */
    public function stepUp(Request $request, StepUpAuthProvider $provider, AuditEventRecorder $audit): JsonResponse
    {
        $validated = $request->validate(['password' => ['required', 'string']]);

        if (! $provider instanceof PasswordReconfirmStepUpProvider || ! $provider->isEnabled()) {
            throw new ForbiddenApiException('STEP_UP_UNAVAILABLE', 'Step-up authentication is not configured for this environment.');
        }

        /** @var User $user */
        $user = $request->user();

        if (! Hash::check($validated['password'], $user->password)) {
            $audit->record(new AuditRecord('internal_user', (string) $user->id, 'identity.step_up.failed', 'user', (string) $user->id, $user->office_id));

            throw ValidationException::withMessages(['password' => ['The password is not correct.']]);
        }

        $provider->markVerified($request, $user);
        $audit->record(new AuditRecord('internal_user', (string) $user->id, 'identity.step_up.verified', 'user', (string) $user->id, $user->office_id));

        return ApiResponse::data(['step_up' => 'verified', 'valid_for_seconds' => (int) config('security.step_up.ttl_seconds')]);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::guard('internal')->logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return ApiResponse::data(['logged_out' => true]);
    }

    public function me(Request $request, PermissionResolver $permissionResolver): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return ApiResponse::data($this->sessionPayload($user, $permissionResolver));
    }

    /** @return array<string, mixed> */
    private function sessionPayload(User $user, ?PermissionResolver $permissionResolver = null): array
    {
        $permissions = $permissionResolver?->permissionsFor($user)->pluck('code')->values()->all() ?? [];
        $today = now('UTC')->format('Y-m-d');

        return [
            'guard' => 'internal',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'office_id' => $user->office_id,
                'auth_status' => $user->auth_status?->value,
                'must_change_password' => (bool) $user->must_change_password,
                // What the screens need to show an account that is not in their built-in directory.
                'office_code' => $user->office?->code,
                'position' => $user->position,
                'scope' => app(\App\Application\Identity\UserAdministrationService::class)->scopeOf($user),
                'role_codes' => $user->userRoles()->whereNull('ended_at')->whereDate('effective_from', '<=', $today)
                    ->where(fn ($query) => $query->whereNull('effective_to')->orWhereDate('effective_to', '>=', $today))
                    ->with('role:id,code')->get()->pluck('role.code')->filter()->values()->all(),
            ],
            'permissions' => $permissions,
        ];
    }
}

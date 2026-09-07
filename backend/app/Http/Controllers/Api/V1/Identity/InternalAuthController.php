<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Identity;

use App\Application\Identity\PermissionResolver;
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

        return [
            'guard' => 'internal',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'office_id' => $user->office_id,
                'auth_status' => $user->auth_status?->value,
            ],
            'permissions' => $permissions,
        ];
    }
}

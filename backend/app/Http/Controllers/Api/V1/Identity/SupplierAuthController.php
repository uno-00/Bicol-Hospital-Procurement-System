<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Identity;

use App\Http\Controllers\Controller;
use App\Models\SupplierAccount;
use App\Support\Api\ApiResponse;
use App\Support\Api\Exceptions\ForbiddenApiException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

final class SupplierAuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::guard('supplier')->attempt($credentials)) {
            throw ValidationException::withMessages([
                'email' => ['These credentials do not match our records.'],
            ]);
        }

        /** @var SupplierAccount $account */
        $account = Auth::guard('supplier')->user();

        if (! $account->isAuthenticatable()) {
            Auth::guard('supplier')->logout();

            throw new ForbiddenApiException('ACCOUNT_INACTIVE', 'This supplier account is not active.');
        }

        $request->session()->regenerate();

        return ApiResponse::data($this->sessionPayload($account));
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::guard('supplier')->logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return ApiResponse::data(['logged_out' => true]);
    }

    public function me(Request $request): JsonResponse
    {
        /** @var SupplierAccount $account */
        $account = $request->user();

        return ApiResponse::data($this->sessionPayload($account));
    }

    /** @return array<string, mixed> */
    private function sessionPayload(SupplierAccount $account): array
    {
        return [
            'guard' => 'supplier',
            'account' => [
                'id' => $account->id,
                'email' => $account->email,
                'supplier_id' => $account->supplier_id,
                'auth_status' => $account->auth_status?->value,
            ],
        ];
    }
}

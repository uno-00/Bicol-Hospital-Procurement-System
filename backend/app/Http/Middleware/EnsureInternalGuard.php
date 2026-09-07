<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\SupplierAccount;
use App\Models\User;
use App\Support\Api\Exceptions\ForbiddenApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class EnsureInternalGuard
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user instanceof SupplierAccount) {
            throw new ForbiddenApiException('INTERNAL_GUARD_REQUIRED', 'Internal staff authentication is required.');
        }

        if ($user instanceof User && ! $user->isAuthenticatable()) {
            throw new ForbiddenApiException('ACCOUNT_INACTIVE', 'This account is not active.');
        }

        return $next($request);
    }
}

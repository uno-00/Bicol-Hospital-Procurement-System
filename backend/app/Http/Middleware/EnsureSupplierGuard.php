<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\SupplierAccount;
use App\Models\User;
use App\Support\Api\Exceptions\ForbiddenApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class EnsureSupplierGuard
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user instanceof User) {
            throw new ForbiddenApiException('SUPPLIER_GUARD_REQUIRED', 'Supplier authentication is required.');
        }

        if ($user instanceof SupplierAccount && ! $user->isAuthenticatable()) {
            throw new ForbiddenApiException('ACCOUNT_INACTIVE', 'This supplier account is not active.');
        }

        return $next($request);
    }
}

<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Duplicate-request protection for every command: when a POST carries an
 * Idempotency-Key header, a repeat of the same request by the same actor
 * replays the first response instead of acting twice (a double-click or a
 * network retry). Requests without the header behave as before.
 */
final class OptionalIdempotencyKey
{
    public function __construct(private readonly RequireIdempotencyKey $idempotency) {}

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->getMethod() !== 'POST' || ! $request->headers->has(RequireIdempotencyKey::HEADER)) {
            return $next($request);
        }

        return $this->idempotency->handle($request, $next);
    }
}

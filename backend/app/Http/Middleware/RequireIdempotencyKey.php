<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Idempotency\IdempotencyStore;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class RequireIdempotencyKey
{
    public const HEADER = 'Idempotency-Key';

    public function __construct(private readonly IdempotencyStore $store) {}

    public function handle(Request $request, Closure $next): Response
    {
        $key = $request->headers->get(self::HEADER);

        if (! is_string($key) || trim($key) === '') {
            throw new BusinessValidationException(
                'IDEMPOTENCY_KEY_REQUIRED',
                'Idempotency-Key header is required for this command.',
                ['idempotency_key' => ['Provide a unique Idempotency-Key header.']],
            );
        }

        if (strlen($key) > 128) {
            throw new BusinessValidationException(
                'IDEMPOTENCY_KEY_INVALID',
                'Idempotency-Key is too long.',
                ['idempotency_key' => ['Maximum length is 128 characters.']],
            );
        }

        $scopeHash = $this->store->scopeHash($request, $this->actorScope($request));
        $existing = $this->store->findReplay($scopeHash, $key);

        if ($existing !== null) {
            return response()->json($existing->response_body, $existing->response_status)
                ->header('Idempotency-Replayed', 'true');
        }

        $request->attributes->set('idempotency_key', $key);
        $request->attributes->set('idempotency_scope_hash', $scopeHash);

        /** @var Response $response */
        $response = $next($request);

        if ($response instanceof JsonResponse) {
            try {
                $this->store->store(
                    scopeHash: $scopeHash,
                    idempotencyKey: $key,
                    request: $request,
                    responseStatus: $response->getStatusCode(),
                    responseBody: $response->getData(true),
                );
            } catch (QueryException $exception) {
                $existing = $this->store->findReplay($scopeHash, $key);

                if ($existing !== null) {
                    return response()->json($existing->response_body, $existing->response_status)
                        ->header('Idempotency-Replayed', 'true');
                }

                throw $exception;
            }
        }

        return $response;
    }

    private function actorScope(Request $request): ?string
    {
        $user = $request->user();

        // Staff and supplier ids overlap, so the guard is part of the scope.
        return match (true) {
            $user instanceof \App\Models\SupplierAccount => 'supplier:'.$user->getAuthIdentifier(),
            $user !== null => 'user:'.$user->getAuthIdentifier(),
            default => null,
        };
    }
}

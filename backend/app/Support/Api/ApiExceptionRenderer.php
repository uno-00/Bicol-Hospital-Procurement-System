<?php

declare(strict_types=1);

namespace App\Support\Api;

use App\Http\Middleware\AssignRequestId;
use App\Support\Api\Exceptions\ApiException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

final class ApiExceptionRenderer
{
    public function render(Throwable $throwable, Request $request): ?\Illuminate\Http\JsonResponse
    {
        if (! $request->is('api/*')) {
            return null;
        }

        $requestId = $request->attributes->get(AssignRequestId::ATTRIBUTE);

        if ($throwable instanceof ApiException) {
            return ApiResponse::error($throwable->toPayload(is_string($requestId) ? $requestId : null), $throwable->status);
        }

        if ($throwable instanceof ValidationException) {
            return ApiResponse::error(new ApiErrorPayload(
                code: 'VALIDATION_FAILED',
                message: 'The given data was invalid.',
                fieldErrors: $throwable->errors(),
                requestId: is_string($requestId) ? $requestId : null,
            ), 422);
        }

        if ($throwable instanceof AuthenticationException) {
            return ApiResponse::error(new ApiErrorPayload(
                code: 'UNAUTHENTICATED',
                message: 'Authentication is required.',
                requestId: is_string($requestId) ? $requestId : null,
            ), 401);
        }

        if ($throwable instanceof ModelNotFoundException) {
            return ApiResponse::error(new ApiErrorPayload(
                code: 'NOT_FOUND',
                message: 'The requested resource was not found.',
                requestId: is_string($requestId) ? $requestId : null,
            ), 404);
        }

        if ($throwable instanceof HttpExceptionInterface) {
            $status = $throwable->getStatusCode();

            if ($status === 429) {
                return ApiResponse::error(new ApiErrorPayload(
                    code: 'RATE_LIMITED',
                    message: 'Too many requests. Try again later.',
                    requestId: is_string($requestId) ? $requestId : null,
                ), 429);
            }
        }

        if (config('app.debug')) {
            return null;
        }

        return ApiResponse::error(new ApiErrorPayload(
            code: 'INTERNAL_ERROR',
            message: 'An unexpected error occurred.',
            requestId: is_string($requestId) ? $requestId : null,
        ), 500);
    }
}

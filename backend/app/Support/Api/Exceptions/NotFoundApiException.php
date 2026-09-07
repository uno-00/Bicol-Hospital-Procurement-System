<?php

declare(strict_types=1);

namespace App\Support\Api\Exceptions;

final class NotFoundApiException extends ApiException
{
    public function __construct(
        string $errorCode = 'NOT_FOUND',
        string $message = 'The requested resource was not found.',
    ) {
        parent::__construct($errorCode, $message, 404);
    }
}

<?php

declare(strict_types=1);

namespace App\Support\Api\Exceptions;

final class ForbiddenApiException extends ApiException
{
    public function __construct(
        string $errorCode = 'FORBIDDEN',
        string $message = 'You are not authorized to perform this action.',
    ) {
        parent::__construct($errorCode, $message, 403);
    }
}

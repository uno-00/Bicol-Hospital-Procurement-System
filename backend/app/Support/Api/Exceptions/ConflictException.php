<?php

declare(strict_types=1);

namespace App\Support\Api\Exceptions;

final class ConflictException extends ApiException
{
    public function __construct(
        string $errorCode,
        string $message,
        ?array $details = null,
    ) {
        parent::__construct($errorCode, $message, 409, $details);
    }
}

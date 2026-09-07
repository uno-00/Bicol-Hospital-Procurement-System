<?php

declare(strict_types=1);

namespace App\Support\Api\Exceptions;

final class BusinessValidationException extends ApiException
{
    /**
     * @param  array<string, list<string>>|null  $fieldErrors
     */
    public function __construct(
        string $errorCode,
        string $message,
        ?array $fieldErrors = null,
        ?array $details = null,
    ) {
        parent::__construct($errorCode, $message, 422, $details, $fieldErrors);
    }
}

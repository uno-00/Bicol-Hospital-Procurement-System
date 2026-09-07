<?php

declare(strict_types=1);

namespace App\Support\Api\Exceptions;

use App\Support\Api\ApiErrorPayload;
use Exception;
use Throwable;

abstract class ApiException extends Exception
{
    public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $status = 422,
        public readonly ?array $details = null,
        public readonly ?array $fieldErrors = null,
        public readonly ?string $transition = null,
        public readonly ?array $gateResults = null,
        ?Throwable $previous = null,
    ) {
        parent::__construct($message, $status, $previous);
    }

    public function toPayload(?string $requestId = null): ApiErrorPayload
    {
        return new ApiErrorPayload(
            code: $this->errorCode,
            message: $this->getMessage(),
            details: $this->details,
            fieldErrors: $this->fieldErrors,
            transition: $this->transition,
            gateResults: $this->gateResults,
            requestId: $requestId,
        );
    }
}

<?php

declare(strict_types=1);

namespace App\Support\Api;

final class ApiErrorPayload
{
    /**
     * @param  array<string, mixed>|null  $details
     * @param  array<string, list<string>>|null  $fieldErrors
     * @param  list<array<string, mixed>>|null  $gateResults
     */
    public function __construct(
        public string $code,
        public string $message,
        public ?array $details = null,
        public ?array $fieldErrors = null,
        public ?string $transition = null,
        public ?array $gateResults = null,
        public ?string $requestId = null,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        $payload = [
            'code' => $this->code,
            'message' => $this->message,
        ];

        if ($this->details !== null) {
            $payload['details'] = $this->details;
        }

        if ($this->fieldErrors !== null) {
            $payload['field_errors'] = $this->fieldErrors;
        }

        if ($this->transition !== null) {
            $payload['transition'] = $this->transition;
        }

        if ($this->gateResults !== null) {
            $payload['gate_results'] = $this->gateResults;
        }

        if ($this->requestId !== null) {
            $payload['request_id'] = $this->requestId;
        }

        return $payload;
    }
}

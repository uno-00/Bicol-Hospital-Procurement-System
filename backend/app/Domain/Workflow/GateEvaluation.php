<?php

declare(strict_types=1);

namespace App\Domain\Workflow;

final readonly class GateEvaluation
{
    /** @param  array<string, mixed>|null  $details */
    public function __construct(
        public string $gateCode,
        public GateOutcome $outcome,
        public string $message,
        public ?array $details = null,
    ) {}
}

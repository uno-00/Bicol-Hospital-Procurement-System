<?php

declare(strict_types=1);

namespace App\Domain\Workflow;

use App\Models\User;
use App\Models\WorkflowInstance;

final readonly class GateContext
{
    /** @param  array<string, mixed>  $payload */
    public function __construct(
        public WorkflowInstance $instance,
        public string $transitionCode,
        public User $actor,
        public array $payload = [],
    ) {}
}

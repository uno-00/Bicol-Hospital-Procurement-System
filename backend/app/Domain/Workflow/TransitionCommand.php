<?php

declare(strict_types=1);

namespace App\Domain\Workflow;

use App\Models\User;

final readonly class TransitionCommand
{
    /** @param  list<int>  $overrideGateResultIds */
    public function __construct(
        public string $transitionCode,
        public User $actor,
        public ?string $reason = null,
        public ?string $overrideReason = null,
        public array $overrideGateResultIds = [],
        public ?string $requestId = null,
        public ?string $ifMatchHeader = null,
    ) {}
}

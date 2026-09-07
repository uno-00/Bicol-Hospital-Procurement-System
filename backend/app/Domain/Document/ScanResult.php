<?php

declare(strict_types=1);

namespace App\Domain\Document;

final readonly class ScanResult
{
    public function __construct(
        public ScanOutcome $outcome,
        public ?string $details = null,
    ) {}

    public function isClean(): bool
    {
        return $this->outcome === ScanOutcome::Clean;
    }
}

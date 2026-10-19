<?php

declare(strict_types=1);

namespace App\Domain\Bidding;

final readonly class SealedPackage
{
    public function __construct(
        public string $driver,
        public string $keyReference,
        public string $ciphertext,
    ) {}
}

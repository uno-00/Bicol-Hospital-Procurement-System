<?php

declare(strict_types=1);

namespace App\Support;

use InvalidArgumentException;
use Stringable;
use Symfony\Component\Uid\Ulid as SymfonyUlid;

/**
 * Domain identifier strategy: ULID stored as CHAR(26) (ADR-011).
 */
final readonly class Ulid implements Stringable
{
    private function __construct(private string $value) {}

    public static function generate(): self
    {
        return new self((string) new SymfonyUlid);
    }

    public static function fromString(string $value): self
    {
        if (! SymfonyUlid::isValid($value)) {
            throw new InvalidArgumentException('Invalid ULID.');
        }

        return new self(strtoupper($value));
    }

    public function toString(): string
    {
        return $this->value;
    }

    public function equals(self $other): bool
    {
        return $this->value === $other->value;
    }

    public function __toString(): string
    {
        return $this->value;
    }
}

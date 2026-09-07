<?php

declare(strict_types=1);

namespace App\Support;

use InvalidArgumentException;
use Stringable;

/**
 * Monetary amount with fixed decimal precision.
 * Use DECIMAL(18,2) in MySQL for amounts; DECIMAL(18,4) for unit costs.
 * Never use floating-point for financial values (ADR-016).
 */
final readonly class Money implements Stringable
{
    public function __construct(
        public string $amount,
        public string $currency = 'PHP',
    ) {
        if (! preg_match('/^-?\d+(\.\d{1,4})?$/', $this->amount)) {
            throw new InvalidArgumentException('Money amount must be a decimal string.');
        }

        if ($this->currency === '') {
            throw new InvalidArgumentException('Currency cannot be empty.');
        }
    }

    public static function of(string|int|float $amount, string $currency = 'PHP'): self
    {
        if (is_float($amount)) {
            throw new InvalidArgumentException('Do not construct Money from float; use a decimal string.');
        }

        return new self(is_int($amount) ? (string) $amount : $amount, $currency);
    }

    public function equals(self $other): bool
    {
        return $this->currency === $other->currency
            && bccomp($this->amount, $other->amount, 4) === 0;
    }

    public function __toString(): string
    {
        return $this->currency.' '.$this->amount;
    }
}

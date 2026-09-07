<?php

declare(strict_types=1);

namespace App\Support;

use InvalidArgumentException;
use Stringable;

/**
 * Fiscal year as a value object. Exact BRHMC fiscal-year bounds remain configuration.
 */
final readonly class FiscalYear implements Stringable
{
    public function __construct(public int $year)
    {
        if ($this->year < 2000 || $this->year > 2100) {
            throw new InvalidArgumentException('Fiscal year out of supported range.');
        }
    }

    public function __toString(): string
    {
        return (string) $this->year;
    }
}

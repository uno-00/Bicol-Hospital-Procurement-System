<?php

declare(strict_types=1);

namespace App\Support;

use DateTimeImmutable;

/**
 * Clock abstraction so domain/application code is testable without relying on wall time.
 */
interface Clock
{
    public function now(): DateTimeImmutable;
}

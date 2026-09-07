<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum PpmpScope: string
{
    case Division = 'division';
    case Agency = 'agency';
}

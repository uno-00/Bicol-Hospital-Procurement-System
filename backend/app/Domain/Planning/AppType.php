<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum AppType: string
{
    case Indicative = 'indicative';
    case Final = 'final';
    case Supplemental = 'supplemental';
}

<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum IndicativePpmpStatus: string
{
    case Draft = 'draft';
    case Consolidated = 'consolidated';
}

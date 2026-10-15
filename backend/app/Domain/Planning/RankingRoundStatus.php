<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum RankingRoundStatus: string
{
    case Draft = 'draft';
    case Completed = 'completed';
}

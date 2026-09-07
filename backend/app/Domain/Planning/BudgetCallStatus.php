<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum BudgetCallStatus: string
{
    case Draft = 'draft';
    case Open = 'open';
    case Closed = 'closed';
}

<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum SelectionDecisionType: string
{
    case Selected = 'selected';
    case NotSelected = 'not_selected';
}

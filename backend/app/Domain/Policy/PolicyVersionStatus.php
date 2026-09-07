<?php

declare(strict_types=1);

namespace App\Domain\Policy;

enum PolicyVersionStatus: string
{
    case Draft = 'draft';
    case Active = 'active';
    case Superseded = 'superseded';
}

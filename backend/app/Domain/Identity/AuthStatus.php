<?php

declare(strict_types=1);

namespace App\Domain\Identity;

enum AuthStatus: string
{
    case Active = 'active';
    case Disabled = 'disabled';
    case Locked = 'locked';
    case Pending = 'pending';
}

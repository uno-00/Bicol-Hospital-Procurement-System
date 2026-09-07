<?php

declare(strict_types=1);

namespace App\Domain\Document;

enum ScanOutcome: string
{
    case Clean = 'clean';
    case Infected = 'infected';
    case Error = 'error';
}

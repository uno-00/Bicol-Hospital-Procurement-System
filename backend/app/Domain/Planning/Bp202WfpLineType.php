<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum Bp202WfpLineType: string
{
    case Bp202 = 'bp202';
    case Wfp = 'wfp';
}

<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum ProposalStructureType: string
{
    case Single = 'single';
    case MultiItem = 'multi_item';
}

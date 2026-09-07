<?php

declare(strict_types=1);

namespace App\Domain\Identity;

enum OfficeScopeType: string
{
    case OwnOffice = 'own_office';
    case OwnAndDescendants = 'own_and_descendants';
    case ExplicitList = 'explicit_list';
    case AgencyWide = 'agency_wide';
}

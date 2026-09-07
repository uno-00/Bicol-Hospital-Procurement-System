<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum PlanningSectionType: string
{
    case Hgdg = 'hgdg';
    case MarketScoping = 'market_scoping';
    case Tor = 'tor';
    case Wfp = 'wfp';

    /** @return list<string> */
    public static function codes(): array
    {
        return array_map(
            static fn (self $type): string => $type->value,
            self::cases(),
        );
    }
}

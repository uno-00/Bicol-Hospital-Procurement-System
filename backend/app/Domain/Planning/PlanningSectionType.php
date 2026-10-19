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

    /**
     * BRHMC answer C1: Market Scoping, TOR and WFP are mandatory. HGDG is
     * attached only when the project is gender-responsive.
     */
    public function isRequiredForSubmission(): bool
    {
        return $this !== self::Hgdg;
    }

    public function managePermission(): string
    {
        return match ($this) {
            self::Hgdg => 'planning.hgdg.manage',
            self::MarketScoping => 'planning.market_scoping.manage',
            self::Tor => 'planning.tor.manage',
            self::Wfp => 'planning.wfp.manage',
        };
    }
}

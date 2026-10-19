<?php

declare(strict_types=1);

namespace App\Infrastructure\Bidding;

use App\Domain\Bidding\SealedBidVault;
use App\Domain\Bidding\SealedPackage;
use App\Support\Api\Exceptions\BusinessValidationException;

/** The default: no custody decided, so no bid can be sealed or opened. */
final class UndecidedCustodyVault implements SealedBidVault
{
    public function driver(): string
    {
        return 'undecided';
    }

    public function isConfigured(): bool
    {
        return false;
    }

    public function seal(string $plaintext): SealedPackage
    {
        throw self::refusal();
    }

    public function open(SealedPackage $package): string
    {
        throw self::refusal();
    }

    public static function refusal(): BusinessValidationException
    {
        return new BusinessValidationException(
            'BID_KEY_CUSTODY_UNDECIDED',
            'Sealed bids cannot be accepted yet: BRHMC has not decided who holds the bid key (decision register, open item 3).',
            ['bid' => ['Bid intake is unavailable until key custody is configured.']],
        );
    }
}

<?php

declare(strict_types=1);

namespace App\Domain\Bidding;

/**
 * Seals bid contents so they do not exist in readable form until the
 * authorised opening (docs/07 §8, FR-BID-003). Who holds the key — one
 * server-held key, or shares split among BAC members — is open item 3 in
 * docs/09-decision-register.md. Each answer is a driver behind this interface.
 */
interface SealedBidVault
{
    /** Short name stored with each sealed package, so it is opened by the same custody. */
    public function driver(): string;

    /** False while the custody is undecided: bids must then be refused. */
    public function isConfigured(): bool;

    public function seal(string $plaintext): SealedPackage;

    /** Only called by the authorised opening. */
    public function open(SealedPackage $package): string;
}

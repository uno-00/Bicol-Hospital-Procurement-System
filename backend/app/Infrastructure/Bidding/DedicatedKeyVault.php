<?php

declare(strict_types=1);

namespace App\Infrastructure\Bidding;

use App\Domain\Bidding\SealedBidVault;
use App\Domain\Bidding\SealedPackage;
use RuntimeException;

/**
 * Production custody for sealed bids: AES-256-GCM under a key of its own (BID_SEALING_KEY, 32 bytes,
 * base64), kept by the IT administrator in the server's environment, apart from the database, the
 * application key and the backups of either. Bids are sealed on receipt and opened only by the
 * authorised bid opening (BidOpeningService: after the deadline, quorum, step-up), never by a screen
 * or an administrator. The trade-off, stated plainly: a person holding both this key and a copy of
 * the database could read a bid before opening; keep the key and the database with different people.
 */
final class DedicatedKeyVault implements SealedBidVault
{
    private const CIPHER = 'aes-256-gcm';

    private readonly string $key;

    public function __construct(string $encodedKey)
    {
        $raw = base64_decode(str_starts_with($encodedKey, 'base64:') ? substr($encodedKey, 7) : $encodedKey, true);
        $this->key = $raw !== false && strlen($raw) === 32 ? $raw : '';
    }

    public function driver(): string
    {
        return 'dedicated_key';
    }

    public function isConfigured(): bool
    {
        return $this->key !== '';
    }

    public function seal(string $plaintext): SealedPackage
    {
        $this->assertUsable();
        $iv = random_bytes(12);
        $tag = '';
        $ciphertext = openssl_encrypt($plaintext, self::CIPHER, $this->key, OPENSSL_RAW_DATA, $iv, $tag);

        if ($ciphertext === false) {
            throw new RuntimeException('The bid could not be sealed.');
        }

        return new SealedPackage($this->driver(), 'dedicated_key:'.substr(hash('sha256', $this->key), 0, 12), base64_encode($iv.$tag.$ciphertext));
    }

    public function open(SealedPackage $package): string
    {
        $this->assertUsable();
        $raw = base64_decode($package->ciphertext, true);

        if ($raw === false || strlen($raw) < 28 || $package->driver !== $this->driver()) {
            throw new RuntimeException('The sealed package is not readable by this custody.');
        }

        $plaintext = openssl_decrypt(substr($raw, 28), self::CIPHER, $this->key, OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));

        if ($plaintext === false) {
            throw new RuntimeException('The sealed package failed its integrity check (wrong key or altered file).');
        }

        return $plaintext;
    }

    private function assertUsable(): void
    {
        if (! $this->isConfigured()) {
            throw new RuntimeException('BID_SEALING_KEY is missing or not 32 bytes (base64). Generate one with: php artisan bpms:sealing-key');
        }
    }
}

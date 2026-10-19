<?php

declare(strict_types=1);

namespace App\Infrastructure\Bidding;

use App\Domain\Bidding\SealedBidVault;
use App\Domain\Bidding\SealedPackage;
use RuntimeException;

/**
 * Development and test custody only: AES-256-GCM under one key derived from
 * the application key. It is not a proposal for open item 3 and refuses to
 * run in production, where a single server-held key is exactly the choice
 * BRHMC has not made.
 */
final class LocalTestVault implements SealedBidVault
{
    private const CIPHER = 'aes-256-gcm';

    public function __construct(private readonly string $appKey, private readonly bool $production) {}

    public function driver(): string
    {
        return 'local_test';
    }

    public function isConfigured(): bool
    {
        return ! $this->production && $this->appKey !== '';
    }

    public function seal(string $plaintext): SealedPackage
    {
        $this->assertUsable();
        $iv = random_bytes(12);
        $tag = '';
        $ciphertext = openssl_encrypt($plaintext, self::CIPHER, $this->key(), OPENSSL_RAW_DATA, $iv, $tag);

        if ($ciphertext === false) {
            throw new RuntimeException('The bid could not be sealed.');
        }

        return new SealedPackage($this->driver(), 'local_test:v1', base64_encode($iv.$tag.$ciphertext));
    }

    public function open(SealedPackage $package): string
    {
        $this->assertUsable();
        $raw = base64_decode($package->ciphertext, true);

        if ($raw === false || strlen($raw) < 28 || $package->driver !== $this->driver()) {
            throw new RuntimeException('The sealed package is not readable by this custody.');
        }

        $plaintext = openssl_decrypt(substr($raw, 28), self::CIPHER, $this->key(), OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));

        if ($plaintext === false) {
            throw new RuntimeException('The sealed package failed its integrity check.');
        }

        return $plaintext;
    }

    private function key(): string
    {
        return hash('sha256', 'bpms-sealed-bid|'.$this->appKey, true);
    }

    private function assertUsable(): void
    {
        if (! $this->isConfigured()) {
            throw UndecidedCustodyVault::refusal();
        }
    }
}

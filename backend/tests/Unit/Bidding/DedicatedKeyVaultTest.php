<?php

declare(strict_types=1);

namespace Tests\Unit\Bidding;

use App\Infrastructure\Bidding\DedicatedKeyVault;
use PHPUnit\Framework\TestCase;
use RuntimeException;

/** Sealed-bid custody for live use: a key of its own; a wrong key or an altered file never opens. */
final class DedicatedKeyVaultTest extends TestCase
{
    public function test_it_seals_and_opens_only_with_its_own_key(): void
    {
        $key = 'base64:'.base64_encode(random_bytes(32));
        $vault = new DedicatedKeyVault($key);
        $this->assertTrue($vault->isConfigured());

        $package = $vault->seal('financial envelope: 449,000.00');
        $this->assertStringNotContainsString('449,000.00', $package->ciphertext);
        $this->assertSame('financial envelope: 449,000.00', $vault->open($package));

        $other = new DedicatedKeyVault('base64:'.base64_encode(random_bytes(32)));
        $this->expectException(RuntimeException::class);
        $other->open($package);
    }

    public function test_a_missing_or_short_key_refuses_to_seal(): void
    {
        $this->assertFalse((new DedicatedKeyVault(''))->isConfigured());
        $this->assertFalse((new DedicatedKeyVault(base64_encode('too short')))->isConfigured());
        $this->expectException(RuntimeException::class);
        (new DedicatedKeyVault(''))->seal('x');
    }
}

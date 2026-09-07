<?php

declare(strict_types=1);

namespace Tests\Unit\Support;

use App\Support\Money;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

final class MoneyTest extends TestCase
{
    #[Test]
    public function it_accepts_decimal_strings(): void
    {
        $money = Money::of('1500.50');

        $this->assertSame('1500.50', $money->amount);
        $this->assertSame('PHP', $money->currency);
    }

    #[Test]
    public function it_rejects_floats(): void
    {
        $this->expectException(InvalidArgumentException::class);

        Money::of(10.5);
    }
}

<?php

namespace Database\Factories;

use App\Domain\Identity\AuthStatus;
use App\Models\Supplier;
use App\Models\SupplierAccount;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<SupplierAccount>
 */
class SupplierAccountFactory extends Factory
{
    protected $model = SupplierAccount::class;

    protected static ?string $password;

    public function definition(): array
    {
        return [
            'supplier_id' => Supplier::factory(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'auth_status' => AuthStatus::Active,
            'remember_token' => Str::random(10),
        ];
    }
}

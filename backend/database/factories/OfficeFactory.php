<?php

namespace Database\Factories;

use App\Models\Office;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Office>
 */
class OfficeFactory extends Factory
{
    protected $model = Office::class;

    public function definition(): array
    {
        return [
            'code' => strtoupper(fake()->unique()->bothify('OFF-###')),
            'name' => fake()->company(),
            'type' => 'division',
            'status' => 'active',
        ];
    }
}

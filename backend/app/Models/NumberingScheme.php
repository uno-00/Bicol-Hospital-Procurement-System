<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class NumberingScheme extends Model
{
    protected $fillable = [
        'code',
        'name',
        'format_template',
        'scope',
        'reset_period',
        'config',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'config' => 'array',
        ];
    }

    /** @return HasMany<NumberSequenceCounter, $this> */
    public function counters(): HasMany
    {
        return $this->hasMany(NumberSequenceCounter::class);
    }
}

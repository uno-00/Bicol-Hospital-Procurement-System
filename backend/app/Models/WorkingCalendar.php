<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class WorkingCalendar extends Model
{
    protected $fillable = [
        'code',
        'name',
        'status',
    ];

    /** @return HasMany<CalendarEntry, $this> */
    public function entries(): HasMany
    {
        return $this->hasMany(CalendarEntry::class);
    }
}

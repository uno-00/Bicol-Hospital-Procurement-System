<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class CalendarEntry extends Model
{
    protected $fillable = [
        'working_calendar_id',
        'entry_date',
        'entry_type',
        'name',
        'effective_from',
        'effective_to',
    ];

    protected function casts(): array
    {
        return [
            'entry_date' => 'date',
            'effective_from' => 'date',
            'effective_to' => 'date',
        ];
    }

    /** @return BelongsTo<WorkingCalendar, $this> */
    public function calendar(): BelongsTo
    {
        return $this->belongsTo(WorkingCalendar::class, 'working_calendar_id');
    }
}

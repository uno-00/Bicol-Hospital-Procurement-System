<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class DeadlineReminderFiring extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'platform_deadline_probe_id',
        'offset_days',
        'fired_at',
        'notification_id',
    ];

    protected function casts(): array
    {
        return [
            'fired_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<PlatformDeadlineProbe, $this> */
    public function probe(): BelongsTo
    {
        return $this->belongsTo(PlatformDeadlineProbe::class, 'platform_deadline_probe_id');
    }
}

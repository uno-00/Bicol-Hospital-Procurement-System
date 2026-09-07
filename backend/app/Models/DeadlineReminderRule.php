<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class DeadlineReminderRule extends Model
{
    protected $fillable = [
        'entity_type',
        'offset_days',
        'notification_template_id',
        'event_type',
        'enabled',
    ];

    protected function casts(): array
    {
        return [
            'offset_days' => 'array',
            'enabled' => 'boolean',
        ];
    }

    /** @return BelongsTo<NotificationTemplate, $this> */
    public function template(): BelongsTo
    {
        return $this->belongsTo(NotificationTemplate::class, 'notification_template_id');
    }
}

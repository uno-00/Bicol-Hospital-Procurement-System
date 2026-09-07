<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class NotificationDelivery extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'notification_id',
        'channel',
        'status',
        'attempted_at',
        'provider_reference',
        'error_message',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'attempted_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<NotificationRecord, $this> */
    public function notification(): BelongsTo
    {
        return $this->belongsTo(NotificationRecord::class, 'notification_id');
    }
}

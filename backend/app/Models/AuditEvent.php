<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AuditEvent extends Model
{
    public $incrementing = false;

    public $timestamps = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'sequence',
        'actor_type',
        'actor_id',
        'action',
        'entity_type',
        'entity_id',
        'office_id',
        'old_data',
        'new_data',
        'reason',
        'request_id',
        'previous_hash',
        'event_hash',
        'occurred_at',
    ];

    public function getConnectionName(): ?string
    {
        return (string) config('audit.connection');
    }

    protected function casts(): array
    {
        return [
            'old_data' => 'array',
            'new_data' => 'array',
            'occurred_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }
}

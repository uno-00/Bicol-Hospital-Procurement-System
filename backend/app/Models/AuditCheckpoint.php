<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AuditCheckpoint extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'sequence_end',
        'event_hash',
        'note',
    ];

    public function getConnectionName(): ?string
    {
        return (string) config('audit.connection');
    }

    protected function casts(): array
    {
        return [
            'created_at' => 'datetime',
        ];
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ReminderFiring extends Model
{
    public $timestamps = false;

    protected $table = 'reminder_firings';

    protected $fillable = ['source', 'entity_id', 'due_key', 'offset_days', 'recipient', 'fired_at'];

    protected function casts(): array
    {
        return ['offset_days' => 'integer', 'fired_at' => 'datetime'];
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProcurementCalendarChange extends Model
{
    public $timestamps = false;

    protected $table = 'procurement_calendar_changes';

    protected $fillable = ['procurement_calendar_event_id', 'from_at', 'to_at', 'reason', 'bid_bulletin_id', 'changed_by', 'changed_at'];

    protected function casts(): array
    {
        return ['from_at' => 'datetime', 'to_at' => 'datetime', 'changed_at' => 'datetime'];
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProcurementCalendarEvent extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'procurement_calendar_events';

    protected $fillable = ['id', 'procurement_activity_id', 'type', 'label', 'planned_at', 'actual_at', 'venue', 'responsible', 'status', 'note', 'created_by'];

    protected function casts(): array
    {
        return ['planned_at' => 'datetime', 'actual_at' => 'datetime'];
    }

    public function changes(): HasMany
    {
        return $this->hasMany(ProcurementCalendarChange::class);
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProcurementSuspension extends Model
{
    public $timestamps = false;

    protected $table = 'procurement_suspensions';

    protected $fillable = ['procurement_activity_id', 'action', 'reason', 'actor_id', 'occurred_at'];

    protected function casts(): array
    {
        return ['occurred_at' => 'datetime'];
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProcurementClarification extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'procurement_clarifications';

    protected $fillable = ['id', 'procurement_activity_id', 'question', 'asked_by_name', 'supplier_id', 'channel', 'asked_at', 'answer', 'answered_by', 'answered_at', 'bid_bulletin_id', 'recorded_by'];

    protected function casts(): array
    {
        return ['asked_at' => 'datetime', 'answered_at' => 'datetime'];
    }
}

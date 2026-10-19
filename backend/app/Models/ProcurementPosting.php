<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProcurementPosting extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $table = 'procurement_postings';

    protected $fillable = ['id', 'procurement_activity_id', 'channel', 'reference', 'posted_on', 'note', 'recorded_by', 'recorded_at'];

    protected function casts(): array
    {
        return ['posted_on' => 'date:Y-m-d', 'recorded_at' => 'datetime'];
    }
}

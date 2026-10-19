<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidOpeningRecord extends Model
{
    public $timestamps = false;

    protected $table = 'bid_opening_records';

    protected $fillable = ['bid_opening_id', 'version', 'readings', 'content_hash', 'reason', 'recorded_by', 'recorded_at'];

    protected function casts(): array
    {
        return ['version' => 'integer', 'readings' => 'array', 'recorded_at' => 'datetime'];
    }
}

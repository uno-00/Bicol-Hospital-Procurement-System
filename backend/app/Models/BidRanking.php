<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidRanking extends Model
{
    public $timestamps = false;

    protected $table = 'bid_rankings';

    protected $fillable = ['procurement_activity_id', 'version', 'entries', 'legal_policy_version_id', 'reason', 'recorded_by', 'recorded_at'];

    protected function casts(): array
    {
        return ['version' => 'integer', 'entries' => 'array', 'recorded_at' => 'datetime'];
    }
}

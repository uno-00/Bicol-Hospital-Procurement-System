<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidEvaluationEntry extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $table = 'bid_evaluation_entries';

    protected $fillable = ['id', 'procurement_activity_id', 'bid_submission_id', 'kind', 'result', 'data', 'version', 'supersedes_id', 'reason', 'recorded_by', 'recorded_at'];

    protected function casts(): array
    {
        return ['data' => 'array', 'version' => 'integer', 'recorded_at' => 'datetime'];
    }
}

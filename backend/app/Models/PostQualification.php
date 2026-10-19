<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PostQualification extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'post_qualifications';

    protected $fillable = ['id', 'procurement_activity_id', 'bid_submission_id', 'rank', 'calculated_amount', 'status', 'findings', 'findings_by', 'findings_at', 'decided_by', 'decided_at', 'decision_reason', 'record_version'];

    protected function casts(): array
    {
        return ['rank' => 'integer', 'calculated_amount' => 'decimal:2', 'findings' => 'array', 'findings_at' => 'datetime', 'decided_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function submission(): BelongsTo
    {
        return $this->belongsTo(BidSubmission::class, 'bid_submission_id');
    }
}

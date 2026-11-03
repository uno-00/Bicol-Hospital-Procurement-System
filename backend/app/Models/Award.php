<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Award extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'awards';

    protected $fillable = ['id', 'procurement_activity_id', 'bid_submission_id', 'supplier_id', 'amount', 'resolution_number', 'resolution_date', 'resolution_summary', 'recorded_by', 'conflict_check', 'conflict_checked_by', 'conflict_checked_at', 'status', 'decided_by', 'decided_at', 'decline_reason', 'noa_number', 'noa_issued_by', 'noa_issued_at', 'bac_resolution_id', 'record_version'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'resolution_date' => 'date:Y-m-d', 'conflict_check' => 'array', 'conflict_checked_at' => 'datetime', 'decided_at' => 'datetime', 'noa_issued_at' => 'datetime', 'noa_received_on' => 'date:Y-m-d', 'noa_receipt_recorded_at' => 'datetime', 'philgeps_notice_recorded_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function submission(): BelongsTo
    {
        return $this->belongsTo(BidSubmission::class, 'bid_submission_id');
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }
}

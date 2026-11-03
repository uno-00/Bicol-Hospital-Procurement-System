<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Contract extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'contracts';

    protected $fillable = ['id', 'business_number', 'procurement_activity_id', 'award_id', 'supplier_id', 'title', 'amount', 'terms', 'delivery_period', 'status', 'signature_ladder', 'legal_policy_version_id', 'legal_review_remarks', 'legal_reviewed_by', 'legal_reviewed_at', 'security_form', 'security_amount', 'security_reference', 'security_received_at', 'security_validated_by', 'security_validated_at', 'content_hash', 'ntp_number', 'ntp_issued_by', 'ntp_issued_at', 'ntp_effective_on', 'completion_due_on', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'signature_ladder' => 'array', 'legal_reviewed_at' => 'datetime', 'security_amount' => 'decimal:2', 'security_received_at' => 'datetime', 'security_validated_at' => 'datetime', 'ntp_issued_at' => 'datetime', 'ntp_received_on' => 'date:Y-m-d', 'ntp_receipt_recorded_at' => 'datetime', 'philgeps_notice_recorded_at' => 'datetime', 'ntp_effective_on' => 'date:Y-m-d', 'completion_due_on' => 'date:Y-m-d', 'record_version' => 'integer'];
    }

    public function award(): BelongsTo
    {
        return $this->belongsTo(Award::class);
    }

    public function signatures(): HasMany
    {
        return $this->hasMany(ContractSignature::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }
}

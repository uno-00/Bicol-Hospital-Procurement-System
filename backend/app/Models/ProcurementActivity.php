<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class ProcurementActivity extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'procurement_activities';

    protected $fillable = ['id', 'business_number', 'fiscal_year', 'office_id', 'purchase_request_id', 'caf_id', 'title', 'abc', 'category', 'description', 'delivery_period', 'mode_recommendation', 'mode_requested_by', 'mode_requested_at', 'mode_code', 'mode_label', 'mode_justification', 'mode_decided_by', 'mode_decided_at', 'suspended_at', 'suspended_by', 'suspend_reason', 'workflow_instance_id', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['fiscal_year' => 'integer', 'abc' => 'decimal:2', 'mode_recommendation' => 'array', 'mode_requested_at' => 'datetime', 'mode_decided_at' => 'datetime', 'suspended_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function workflowInstance(): BelongsTo
    {
        return $this->belongsTo(WorkflowInstance::class);
    }

    public function purchaseRequest(): BelongsTo
    {
        return $this->belongsTo(PurchaseRequest::class);
    }

    public function caf(): BelongsTo
    {
        return $this->belongsTo(Caf::class);
    }

    public function calendarEvents(): HasMany
    {
        return $this->hasMany(ProcurementCalendarEvent::class);
    }

    public function postings(): HasMany
    {
        return $this->hasMany(ProcurementPosting::class);
    }

    public function bulletins(): HasMany
    {
        return $this->hasMany(BidBulletin::class);
    }

    public function clarifications(): HasMany
    {
        return $this->hasMany(ProcurementClarification::class);
    }

    public function submissions(): HasMany
    {
        return $this->hasMany(BidSubmission::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(ProcurementAssignment::class);
    }

    public function opening(): HasOne
    {
        return $this->hasOne(BidOpening::class);
    }

    public function postQualifications(): HasMany
    {
        return $this->hasMany(PostQualification::class);
    }

    public function protests(): HasMany
    {
        return $this->hasMany(BidProtest::class);
    }

    public function awards(): HasMany
    {
        return $this->hasMany(Award::class);
    }

    public function contract(): HasOne
    {
        return $this->hasOne(Contract::class);
    }
}

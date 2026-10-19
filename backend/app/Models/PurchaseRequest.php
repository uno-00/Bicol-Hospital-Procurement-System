<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseRequest extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'purchase_requests';

    protected $fillable = ['id', 'business_number', 'fiscal_year', 'office_id', 'division_id', 'final_ppmp_id', 'final_ppmp_item_id', 'project_proposal_id', 'fund_id', 'title', 'purpose', 'category', 'total', 'market_study', 'tor', 'myca_request_id', 'workflow_instance_id', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['fiscal_year' => 'integer', 'total' => 'decimal:2', 'market_study' => 'array', 'tor' => 'array', 'record_version' => 'integer'];
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PurchaseRequestLine::class);
    }

    public function workflowInstance(): BelongsTo
    {
        return $this->belongsTo(WorkflowInstance::class);
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(FinalPpmpItem::class, 'final_ppmp_item_id');
    }

    public function fund(): BelongsTo
    {
        return $this->belongsTo(Fund::class);
    }

    public function cafs(): HasMany
    {
        return $this->hasMany(Caf::class);
    }
}

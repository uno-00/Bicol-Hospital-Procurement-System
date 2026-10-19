<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FundAllocation extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'fiscal_year', 'office_id', 'business_number', 'title', 'kind', 'purpose', 'requested_amount', 'workflow_instance_id', 'confirmed_lines', 'confirmed_amount', 'confirmed_by', 'confirmed_at', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['fiscal_year' => 'integer', 'requested_amount' => 'decimal:2', 'confirmed_lines' => 'array', 'confirmed_amount' => 'decimal:2', 'confirmed_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function lines(): HasMany
    {
        return $this->hasMany(FundAllocationLine::class);
    }

    public function workflowInstance(): BelongsTo
    {
        return $this->belongsTo(WorkflowInstance::class);
    }

    public function office(): BelongsTo
    {
        return $this->belongsTo(Office::class);
    }
}

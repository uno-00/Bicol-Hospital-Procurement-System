<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProjectProposal extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'budget_call_id',
        'workflow_instance_id',
        'office_id',
        'business_number',
        'structure_type',
        'title',
        'objective',
        'total_estimated_amount',
        'currency',
        'requires_myca',
        'target_implementation_year',
        'details',
        'created_by',
        'record_version',
    ];

    protected function casts(): array
    {
        return [
            'total_estimated_amount' => 'decimal:2',
            'requires_myca' => 'boolean',
            'details' => 'array',
            'record_version' => 'integer',
        ];
    }

    public function budgetCall(): BelongsTo
    {
        return $this->belongsTo(BudgetCall::class);
    }

    public function workflowInstance(): BelongsTo
    {
        return $this->belongsTo(WorkflowInstance::class);
    }

    public function office(): BelongsTo
    {
        return $this->belongsTo(Office::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(ProjectProposalItem::class)->orderBy('line_number');
    }

    public function yearAmounts(): HasMany
    {
        return $this->hasMany(ProjectProposalYearAmount::class)->orderBy('fiscal_year');
    }

    public function planningSections(): HasMany
    {
        return $this->hasMany(ProposalPlanningSection::class);
    }

    public function snapshots(): HasMany
    {
        return $this->hasMany(ProjectProposalSnapshot::class)->orderBy('snapshot_number');
    }
}

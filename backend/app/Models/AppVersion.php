<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class AppVersion extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'budget_call_id',
        'fiscal_year',
        'app_type',
        'version_number',
        'business_number',
        'workflow_instance_id',
        'project_ranking_id',
        'source_ppmp_version_id',
        'supersedes_app_version_id',
        'office_id',
        'total_amount',
        'currency',
        'content_hash',
        'created_by',
        'locked_by',
        'locked_at',
        'record_version',
    ];

    protected function casts(): array
    {
        return [
            'fiscal_year' => 'integer',
            'version_number' => 'integer',
            'total_amount' => 'decimal:2',
            'locked_at' => 'datetime',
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

    public function items(): HasMany
    {
        return $this->hasMany(AppItem::class)->orderBy('line_number');
    }

    public function supersedes(): BelongsTo
    {
        return $this->belongsTo(self::class, 'supersedes_app_version_id');
    }

    public function supersededBy(): HasOne
    {
        return $this->hasOne(self::class, 'supersedes_app_version_id');
    }

    public function revision(): HasOne
    {
        return $this->hasOne(AppRevision::class);
    }

    public function dbmPackage(): HasOne
    {
        return $this->hasOne(PlanningDbmPackage::class);
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProjectRanking extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'budget_call_id',
        'source_ppmp_version_id',
        'legal_policy_version_id',
        'status',
        'final_order',
        'final_order_hash',
        'created_by',
        'completed_by',
        'completed_at',
        'record_version',
    ];

    protected function casts(): array
    {
        return [
            'final_order' => 'array',
            'completed_at' => 'datetime',
            'record_version' => 'integer',
        ];
    }

    public function budgetCall(): BelongsTo
    {
        return $this->belongsTo(BudgetCall::class);
    }

    public function sourcePpmpVersion(): BelongsTo
    {
        return $this->belongsTo(IndicativePpmpVersion::class, 'source_ppmp_version_id');
    }

    public function policyVersion(): BelongsTo
    {
        return $this->belongsTo(LegalPolicyVersion::class, 'legal_policy_version_id');
    }

    public function entries(): HasMany
    {
        return $this->hasMany(RankingEntry::class)->orderByRaw('CASE WHEN `rank` IS NULL THEN 1 ELSE 0 END')->orderBy('rank');
    }

    public function selectionDecisions(): HasMany
    {
        return $this->hasMany(SelectionDecision::class);
    }
}

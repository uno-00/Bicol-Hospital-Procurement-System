<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PlanningBp202WfpPackage extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'budget_call_id',
        'source_ppmp_version_id',
        'status',
        'created_by',
        'record_version',
        'version_number',
        'supersedes_package_id',
    ];

    protected function casts(): array
    {
        return [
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

    public function lines(): HasMany
    {
        return $this->hasMany(PlanningBp202WfpLine::class)->orderBy('line_type')->orderBy('line_number');
    }
}

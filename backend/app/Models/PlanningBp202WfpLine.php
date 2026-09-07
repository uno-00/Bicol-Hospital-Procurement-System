<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PlanningBp202WfpLine extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'planning_bp202_wfp_package_id',
        'line_type',
        'line_number',
        'indicative_ppmp_item_id',
        'project_proposal_id',
        'fiscal_year',
        'description',
        'amount',
        'currency',
        'metadata',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'metadata' => 'array',
        ];
    }

    public function package(): BelongsTo
    {
        return $this->belongsTo(PlanningBp202WfpPackage::class, 'planning_bp202_wfp_package_id');
    }

    public function ppmpItem(): BelongsTo
    {
        return $this->belongsTo(IndicativePpmpItem::class, 'indicative_ppmp_item_id');
    }

    public function projectProposal(): BelongsTo
    {
        return $this->belongsTo(ProjectProposal::class);
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class IndicativePpmpItem extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'indicative_ppmp_version_id',
        'project_proposal_id',
        'project_proposal_item_id',
        'line_number',
        'description',
        'amount',
        'currency',
        'office_id',
        'category',
        'expense_class',
        'quantity',
        'unit',
        'schedule',
        'requires_myca',
        'fund_source',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'requires_myca' => 'boolean',
        ];
    }

    public function version(): BelongsTo
    {
        return $this->belongsTo(IndicativePpmpVersion::class, 'indicative_ppmp_version_id');
    }

    public function projectProposal(): BelongsTo
    {
        return $this->belongsTo(ProjectProposal::class);
    }

    public function projectProposalItem(): BelongsTo
    {
        return $this->belongsTo(ProjectProposalItem::class);
    }
}

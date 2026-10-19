<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProjectProposalItem extends Model
{
    protected $fillable = [
        'project_proposal_id',
        'line_number',
        'title',
        'description',
        'estimated_amount',
        'unit',
        'quantity',
        'unit_cost',
        'expense_class',
    ];

    protected function casts(): array
    {
        return [
            'estimated_amount' => 'decimal:2',
        ];
    }

    public function proposal(): BelongsTo
    {
        return $this->belongsTo(ProjectProposal::class, 'project_proposal_id');
    }
}

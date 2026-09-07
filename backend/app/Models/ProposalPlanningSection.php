<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProposalPlanningSection extends Model
{
    protected $fillable = [
        'project_proposal_id',
        'section_type',
        'content',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'content' => 'array',
        ];
    }

    public function proposal(): BelongsTo
    {
        return $this->belongsTo(ProjectProposal::class, 'project_proposal_id');
    }
}

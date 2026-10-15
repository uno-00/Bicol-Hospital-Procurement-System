<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Append-only. A correction is a new row whose supersedes_id points at the
 * decision it replaces; the replaced row is never modified.
 */
class SelectionDecision extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'budget_call_id',
        'project_ranking_id',
        'project_proposal_id',
        'rank_at_decision',
        'decision',
        'reason',
        'deviates_from_ranking',
        'supersedes_id',
        'decided_by',
        'decided_at',
    ];

    protected function casts(): array
    {
        return [
            'rank_at_decision' => 'integer',
            'deviates_from_ranking' => 'boolean',
            'decided_at' => 'datetime',
        ];
    }

    /** Decisions that no later decision has superseded. */
    public function scopeCurrent(Builder $query): Builder
    {
        return $query->whereNotExists(function ($sub): void {
            $sub->selectRaw('1')
                ->from('selection_decisions as newer')
                ->whereColumn('newer.supersedes_id', 'selection_decisions.id');
        });
    }

    public function projectProposal(): BelongsTo
    {
        return $this->belongsTo(ProjectProposal::class);
    }

    public function decidedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }
}

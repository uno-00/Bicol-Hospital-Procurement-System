<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RankingEntry extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'project_ranking_id',
        'project_proposal_id',
        'office_id',
        'total_amount',
        'rank',
        'score',
        'remarks',
        'recorded_by',
        'recorded_at',
    ];

    protected function casts(): array
    {
        return [
            'rank' => 'integer',
            'total_amount' => 'decimal:2',
            'score' => 'decimal:4',
            'recorded_at' => 'datetime',
        ];
    }

    public function ranking(): BelongsTo
    {
        return $this->belongsTo(ProjectRanking::class, 'project_ranking_id');
    }

    public function projectProposal(): BelongsTo
    {
        return $this->belongsTo(ProjectProposal::class);
    }

    public function office(): BelongsTo
    {
        return $this->belongsTo(Office::class);
    }
}

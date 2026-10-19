<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AppItem extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'app_version_id',
        'line_number',
        'indicative_ppmp_item_id',
        'project_proposal_id',
        'selection_decision_id',
        'project_rank',
        'office_id',
        'description',
        'amount',
        'currency',
        'inclusion_status',
    ];

    protected function casts(): array
    {
        return [
            'line_number' => 'integer',
            'project_rank' => 'integer',
            'amount' => 'decimal:2',
        ];
    }

    public function appVersion(): BelongsTo
    {
        return $this->belongsTo(AppVersion::class);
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

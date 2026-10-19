<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BudgetCall extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'fiscal_year',
        'title',
        'instructions',
        'opens_at',
        'closes_at',
        'status',
        'opened_by',
        'closed_by',
        'record_version',
        'memorandum_artifact_id',
        'business_number',
        'opens_on',
        'closes_on',
        'details',
    ];

    protected function casts(): array
    {
        return [
            'opens_at' => 'datetime',
            'closes_at' => 'datetime',
            'opens_on' => 'date',
            'closes_on' => 'date',
            'details' => 'array',
            'record_version' => 'integer',
        ];
    }

    public function openedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    public function closedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public function proposals(): HasMany
    {
        return $this->hasMany(ProjectProposal::class);
    }
}

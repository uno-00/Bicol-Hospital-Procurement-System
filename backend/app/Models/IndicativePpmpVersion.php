<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class IndicativePpmpVersion extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'budget_call_id',
        'office_id',
        'scope',
        'version_number',
        'status',
        'created_by',
        'record_version',
        'supersedes_ppmp_version_id',
        'revision_reason',
        'consolidated_at',
        'consolidated_by',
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

    public function office(): BelongsTo
    {
        return $this->belongsTo(Office::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(IndicativePpmpItem::class)->orderBy('line_number');
    }

    public function supersededBy(): HasOne
    {
        return $this->hasOne(self::class, 'supersedes_ppmp_version_id');
    }
}

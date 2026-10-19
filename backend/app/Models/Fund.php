<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Fund extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'fiscal_year', 'business_number', 'title', 'source', 'classification', 'class_code', 'legal_basis', 'allotment_ref', 'amount', 'awaiting_enactment', 'available_until', 'description', 'status', 'recorded_by', 'recorded_at', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['fiscal_year' => 'integer', 'amount' => 'decimal:2', 'awaiting_enactment' => 'boolean', 'available_until' => 'date', 'recorded_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function ledgerEntries(): HasMany
    {
        return $this->hasMany(FundLedgerEntry::class);
    }
}

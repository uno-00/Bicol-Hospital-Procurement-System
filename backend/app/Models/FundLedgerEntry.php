<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FundLedgerEntry extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'entry_number', 'fiscal_year', 'fund_id', 'office_id', 'fund_allocation_id', 'entry_type', 'amount', 'fund_unallocated_before', 'description', 'posted_by', 'posted_at', 'purchase_request_id', 'caf_id'];

    protected function casts(): array
    {
        return ['fiscal_year' => 'integer', 'amount' => 'decimal:2', 'fund_unallocated_before' => 'decimal:2', 'posted_at' => 'datetime'];
    }

}

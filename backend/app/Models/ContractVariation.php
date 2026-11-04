<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContractVariation extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $table = 'contract_variations';

    protected $fillable = ['id', 'contract_id', 'variation_type', 'description', 'amount_change', 'days_change', 'authority_reference', 'reason', 'hope_approved', 'recorded_by', 'recorded_at'];

    protected function casts(): array
    {
        return ['amount_change' => 'decimal:2', 'days_change' => 'integer', 'recorded_at' => 'datetime'];
    }
}

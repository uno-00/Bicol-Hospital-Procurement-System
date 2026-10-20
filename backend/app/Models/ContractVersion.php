<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContractVersion extends Model
{
    public $timestamps = false;

    protected $table = 'contract_versions';

    protected $fillable = ['contract_id', 'version', 'amount', 'completion_due_on', 'contract_variation_id', 'reason', 'recorded_by', 'recorded_at'];

    protected function casts(): array
    {
        return ['version' => 'integer', 'amount' => 'decimal:2', 'completion_due_on' => 'date:Y-m-d', 'recorded_at' => 'datetime'];
    }
}

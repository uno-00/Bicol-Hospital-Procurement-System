<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContractCloseout extends Model
{
    public $timestamps = false;

    protected $table = 'contract_closeouts';

    protected $fillable = ['contract_id', 'evidence_reference', 'remarks', 'recorded_by', 'recorded_at'];

    protected function casts(): array
    {
        return ['recorded_at' => 'datetime'];
    }
}

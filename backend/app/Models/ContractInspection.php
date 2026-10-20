<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContractInspection extends Model
{
    public $timestamps = false;

    protected $table = 'contract_inspections';

    protected $fillable = ['contract_delivery_id', 'inspected_on', 'result', 'findings', 'inspected_by', 'recorded_at'];

    protected function casts(): array
    {
        return ['inspected_on' => 'date:Y-m-d', 'findings' => 'array', 'recorded_at' => 'datetime'];
    }
}

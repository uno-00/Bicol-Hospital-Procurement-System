<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContractRating extends Model
{
    public $timestamps = false;

    protected $table = 'contract_ratings';

    protected $fillable = ['contract_id', 'supplier_id', 'scores', 'overall', 'remarks', 'legal_policy_version_id', 'rated_by', 'rated_at'];

    protected function casts(): array
    {
        return ['scores' => 'array', 'overall' => 'decimal:2', 'rated_at' => 'datetime'];
    }
}

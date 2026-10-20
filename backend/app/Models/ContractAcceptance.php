<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContractAcceptance extends Model
{
    public $timestamps = false;

    protected $table = 'contract_acceptances';

    protected $fillable = ['contract_delivery_id', 'decision', 'reason', 'decided_by', 'decided_at'];

    protected function casts(): array
    {
        return ['decided_at' => 'datetime'];
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContractSignature extends Model
{
    public $timestamps = false;

    protected $table = 'contract_signatures';

    protected $fillable = ['contract_id', 'step', 'signatory_role', 'signatory_name', 'recorded_by', 'signed_at', 'evidence_reference'];

    protected function casts(): array
    {
        return ['step' => 'integer', 'signed_at' => 'datetime'];
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContractPaymentEvent extends Model
{
    public $timestamps = false;

    protected $table = 'contract_payment_events';

    protected $fillable = ['contract_payment_id', 'status', 'evidence_reference', 'note', 'recorded_by', 'recorded_at'];

    protected function casts(): array
    {
        return ['recorded_at' => 'datetime'];
    }
}

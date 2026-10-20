<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ContractPayment extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'contract_payments';

    protected $fillable = ['id', 'contract_id', 'contract_delivery_id', 'reference', 'amount', 'status', 'created_by'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2'];
    }

    public function events(): HasMany
    {
        return $this->hasMany(ContractPaymentEvent::class);
    }
}

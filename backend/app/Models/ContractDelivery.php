<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ContractDelivery extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'contract_deliveries';

    protected $fillable = ['id', 'contract_id', 'contract_milestone_id', 'reference', 'delivered_on', 'description', 'status', 'recorded_by'];

    protected function casts(): array
    {
        return ['delivered_on' => 'date:Y-m-d'];
    }

    public function inspections(): HasMany
    {
        return $this->hasMany(ContractInspection::class);
    }

    public function acceptances(): HasMany
    {
        return $this->hasMany(ContractAcceptance::class);
    }
}

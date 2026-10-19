<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SupplierStatusEvent extends Model
{
    public $timestamps = false;

    protected $table = 'supplier_status_events';

    protected $fillable = ['supplier_id', 'kind', 'from_status', 'to_status', 'reason', 'reference', 'effective_until', 'actor_type', 'actor_id', 'occurred_at'];

    protected function casts(): array
    {
        return ['effective_until' => 'date:Y-m-d', 'occurred_at' => 'datetime'];
    }
}

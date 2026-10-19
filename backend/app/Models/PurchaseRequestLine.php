<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PurchaseRequestLine extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'purchase_request_lines';

    protected $fillable = ['id', 'purchase_request_id', 'line_number', 'description', 'specification', 'unit', 'quantity', 'unit_cost', 'amount'];

    protected function casts(): array
    {
        return ['line_number' => 'integer', 'quantity' => 'decimal:2', 'unit_cost' => 'decimal:4', 'amount' => 'decimal:2'];
    }
}

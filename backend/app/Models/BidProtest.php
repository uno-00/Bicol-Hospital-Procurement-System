<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidProtest extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'bid_protests';

    protected $fillable = ['id', 'business_number', 'procurement_activity_id', 'supplier_id', 'kind', 'contested_decision', 'grounds', 'filed_at', 'received_by', 'status', 'decision', 'decision_reason', 'resolved_by', 'resolved_at', 'notified_on'];

    protected function casts(): array
    {
        return ['filed_at' => 'datetime', 'resolved_at' => 'datetime', 'notified_on' => 'date:Y-m-d'];
    }
}

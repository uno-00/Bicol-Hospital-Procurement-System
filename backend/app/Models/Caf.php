<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Caf extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'cafs';

    protected $fillable = ['id', 'business_number', 'fiscal_year', 'purchase_request_id', 'office_id', 'division_id', 'fund_id', 'object_of_expenditure', 'amount', 'purpose', 'status', 'prepared_by', 'prepared_at', 'issued_by', 'issued_at', 'content_hash', 'supersedes_id', 'supersession_reason', 'superseded_at', 'released_at', 'record_version'];

    protected function casts(): array
    {
        return ['fiscal_year' => 'integer', 'amount' => 'decimal:2', 'prepared_at' => 'datetime', 'issued_at' => 'datetime', 'superseded_at' => 'datetime', 'released_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function purchaseRequest(): BelongsTo
    {
        return $this->belongsTo(PurchaseRequest::class);
    }

    public function fund(): BelongsTo
    {
        return $this->belongsTo(Fund::class);
    }
}

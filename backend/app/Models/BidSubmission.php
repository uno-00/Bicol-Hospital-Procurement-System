<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BidSubmission extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'bid_submissions';

    /** The sealed package and its key reference never leave the server in a response. */
    protected $hidden = ['sealed_payload', 'key_reference'];

    protected $fillable = ['id', 'procurement_activity_id', 'supplier_id', 'supplier_account_id', 'receipt_number', 'submitted_at', 'custody_driver', 'key_reference', 'sealed_payload', 'package_hash', 'documents_count', 'status', 'withdrawn_at', 'amount_as_read', 'bid_security_form', 'bid_security_amount', 'opened_at'];

    protected function casts(): array
    {
        return ['submitted_at' => 'datetime', 'documents_count' => 'integer', 'withdrawn_at' => 'datetime', 'amount_as_read' => 'decimal:2', 'bid_security_amount' => 'decimal:2', 'opened_at' => 'datetime'];
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function files(): HasMany
    {
        return $this->hasMany(BidSubmissionFile::class);
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SupplierDocument extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'supplier_documents';

    protected $fillable = ['id', 'supplier_id', 'document_type', 'reference_no', 'issued_on', 'valid_until', 'supersedes_id', 'original_filename', 'object_key', 'sha256', 'size_bytes', 'scan_result', 'validation', 'uploaded_by_account'];

    protected function casts(): array
    {
        return ['issued_on' => 'date:Y-m-d', 'valid_until' => 'date:Y-m-d'];
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(SupplierDocumentReview::class);
    }
}

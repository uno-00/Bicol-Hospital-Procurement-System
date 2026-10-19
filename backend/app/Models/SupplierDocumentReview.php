<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SupplierDocumentReview extends Model
{
    public $timestamps = false;

    protected $table = 'supplier_document_reviews';

    protected $fillable = ['supplier_document_id', 'decision', 'reason', 'reviewed_by', 'reviewed_at'];

    protected function casts(): array
    {
        return ['reviewed_at' => 'datetime'];
    }
}

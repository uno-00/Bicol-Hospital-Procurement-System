<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SupplierNotice extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'supplier_notices';

    protected $fillable = ['id', 'supplier_id', 'kind', 'title', 'body', 'entity_type', 'entity_id', 'read_at'];

    protected function casts(): array
    {
        return ['read_at' => 'datetime'];
    }
}

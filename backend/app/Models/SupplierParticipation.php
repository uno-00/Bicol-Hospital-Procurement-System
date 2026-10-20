<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SupplierParticipation extends Model
{
    protected $table = 'supplier_participations';

    protected $fillable = ['supplier_id', 'procurement_activity_id', 'joined_by_account', 'joined_at'];

    protected function casts(): array
    {
        return ['joined_at' => 'datetime'];
    }
}

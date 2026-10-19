<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidBulletin extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $table = 'bid_bulletins';

    protected $fillable = ['id', 'procurement_activity_id', 'sequence', 'business_number', 'subject', 'content', 'material', 'previous_deadline', 'new_deadline', 'deadline_reason', 'issued_by', 'issued_at'];

    protected function casts(): array
    {
        return ['sequence' => 'integer', 'material' => 'boolean', 'previous_deadline' => 'datetime', 'new_deadline' => 'datetime', 'issued_at' => 'datetime'];
    }
}

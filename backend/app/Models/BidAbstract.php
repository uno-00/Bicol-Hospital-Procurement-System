<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidAbstract extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $table = 'bid_abstracts';

    protected $fillable = ['id', 'procurement_activity_id', 'business_number', 'content', 'content_hash', 'generated_by', 'generated_at'];

    protected function casts(): array
    {
        return ['content' => 'array', 'generated_at' => 'datetime'];
    }
}

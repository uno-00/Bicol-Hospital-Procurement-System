<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidOpeningObserver extends Model
{
    protected $table = 'bid_opening_observers';

    protected $fillable = ['bid_opening_id', 'name', 'organization', 'kind', 'signed_in_at', 'recorded_by'];

    protected function casts(): array
    {
        return ['signed_in_at' => 'datetime'];
    }
}

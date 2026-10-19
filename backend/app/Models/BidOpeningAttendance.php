<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidOpeningAttendance extends Model
{
    protected $table = 'bid_opening_attendance';

    protected $fillable = ['bid_opening_id', 'user_id', 'present', 'note', 'recorded_by'];

    protected function casts(): array
    {
        return ['present' => 'boolean'];
    }
}

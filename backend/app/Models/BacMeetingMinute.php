<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BacMeetingMinute extends Model
{
    public $timestamps = false;

    protected $table = 'bac_meeting_minutes';

    protected $fillable = ['bac_meeting_id', 'version', 'content', 'content_hash', 'reason', 'recorded_by', 'recorded_at'];

    protected function casts(): array
    {
        return ['version' => 'integer', 'recorded_at' => 'datetime'];
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BacMeetingAttendance extends Model
{
    protected $table = 'bac_meeting_attendance';

    protected $fillable = ['bac_meeting_id', 'user_id', 'attendee_name', 'attendee_kind', 'present', 'recorded_by'];

    protected function casts(): array
    {
        return ['present' => 'boolean'];
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BacMeeting extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'bac_meetings';

    protected $fillable = ['id', 'business_number', 'bac_committee_id', 'procurement_activity_id', 'meeting_type', 'title', 'scheduled_at', 'venue', 'status', 'held_at', 'cancel_reason', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['scheduled_at' => 'datetime', 'held_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function attendance(): HasMany
    {
        return $this->hasMany(BacMeetingAttendance::class);
    }

    public function minutes(): HasMany
    {
        return $this->hasMany(BacMeetingMinute::class);
    }

    public function committee(): BelongsTo
    {
        return $this->belongsTo(BacCommittee::class, 'bac_committee_id');
    }
}

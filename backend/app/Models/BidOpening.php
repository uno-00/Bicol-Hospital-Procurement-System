<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BidOpening extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'bid_openings';

    protected $fillable = ['id', 'procurement_activity_id', 'scheduled_at', 'venue', 'intake_closed_at', 'intake_closed_by', 'received_count', 'video_reference', 'opened_at', 'opened_by', 'record_version'];

    protected function casts(): array
    {
        return ['scheduled_at' => 'datetime', 'intake_closed_at' => 'datetime', 'received_count' => 'integer', 'opened_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function attendance(): HasMany
    {
        return $this->hasMany(BidOpeningAttendance::class);
    }

    public function observers(): HasMany
    {
        return $this->hasMany(BidOpeningObserver::class);
    }

    public function records(): HasMany
    {
        return $this->hasMany(BidOpeningRecord::class);
    }
}

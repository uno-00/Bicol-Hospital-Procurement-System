<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProcurementAssignment extends Model
{
    public $timestamps = false;

    protected $table = 'procurement_assignments';

    protected $fillable = ['procurement_activity_id', 'user_id', 'role', 'assigned_by', 'assigned_at', 'released_at', 'release_reason'];

    protected function casts(): array
    {
        return ['assigned_at' => 'datetime', 'released_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}

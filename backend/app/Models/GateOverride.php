<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GateOverride extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'gate_result_id',
        'overridden_by',
        'reason',
    ];

    protected function casts(): array
    {
        return [
            'created_at' => 'datetime',
        ];
    }

    public function gateResult(): BelongsTo
    {
        return $this->belongsTo(GateResult::class);
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'overridden_by');
    }
}

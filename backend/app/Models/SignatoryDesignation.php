<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A person designated to sign as a position on the printed forms, for a period. Never deleted. */
class SignatoryDesignation extends Model
{
    protected $fillable = ['position', 'user_id', 'title', 'effective_from', 'effective_to', 'basis', 'designated_by', 'ended_by', 'ended_at', 'end_reason'];

    protected function casts(): array
    {
        return ['effective_from' => 'date', 'effective_to' => 'date', 'ended_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}

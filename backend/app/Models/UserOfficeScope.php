<?php

declare(strict_types=1);

namespace App\Models;

use App\Domain\Identity\OfficeScopeType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserOfficeScope extends Model
{
    protected $fillable = [
        'user_id',
        'office_id',
        'scope_type',
        'effective_from',
        'effective_to',
    ];

    protected function casts(): array
    {
        return [
            'scope_type' => OfficeScopeType::class,
            'effective_from' => 'date',
            'effective_to' => 'date',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function office(): BelongsTo
    {
        return $this->belongsTo(Office::class);
    }
}

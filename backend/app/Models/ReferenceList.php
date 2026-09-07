<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class ReferenceList extends Model
{
    protected $fillable = [
        'code',
        'name',
        'status',
    ];

    /** @return HasMany<ReferenceListItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(ReferenceListItem::class);
    }
}

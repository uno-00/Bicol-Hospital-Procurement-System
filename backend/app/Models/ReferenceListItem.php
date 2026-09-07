<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class ReferenceListItem extends Model
{
    protected $fillable = [
        'reference_list_id',
        'code',
        'label',
        'effective_from',
        'effective_to',
        'metadata',
    ];

    protected function casts(): array
    {
        return [
            'effective_from' => 'date',
            'effective_to' => 'date',
            'metadata' => 'array',
        ];
    }

    /** @return BelongsTo<ReferenceList, $this> */
    public function list(): BelongsTo
    {
        return $this->belongsTo(ReferenceList::class, 'reference_list_id');
    }
}

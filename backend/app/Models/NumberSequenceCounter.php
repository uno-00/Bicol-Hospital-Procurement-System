<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class NumberSequenceCounter extends Model
{
    protected $fillable = [
        'numbering_scheme_id',
        'scope_key',
        'current_value',
    ];

    /** @return BelongsTo<NumberingScheme, $this> */
    public function scheme(): BelongsTo
    {
        return $this->belongsTo(NumberingScheme::class, 'numbering_scheme_id');
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A written invitation to an observer (IRR Sec. 43). Append-only. */
class ObserverInvitation extends Model
{
    protected $fillable = ['procurement_activity_id', 'kind', 'name', 'organization', 'invited_on', 'reference', 'recorded_by'];

    protected function casts(): array
    {
        return ['invited_on' => 'date:Y-m-d'];
    }
}

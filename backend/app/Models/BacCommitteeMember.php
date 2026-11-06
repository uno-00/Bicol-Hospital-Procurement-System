<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BacCommitteeMember extends Model
{
    protected $table = 'bac_committee_members';

    protected $fillable = ['bac_committee_id', 'user_id', 'member_role', 'basis', 'effective_from', 'effective_to', 'end_reason', 'added_by'];

    protected function casts(): array
    {
        return ['effective_from' => 'date:Y-m-d', 'effective_to' => 'date:Y-m-d'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function committee(): BelongsTo
    {
        return $this->belongsTo(BacCommittee::class, 'bac_committee_id');
    }
}

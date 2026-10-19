<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BacCommittee extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'bac_committees';

    protected $fillable = ['id', 'kind', 'name', 'basis', 'effective_from', 'effective_to', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['effective_from' => 'date:Y-m-d', 'effective_to' => 'date:Y-m-d', 'record_version' => 'integer'];
    }

    public function members(): HasMany
    {
        return $this->hasMany(BacCommitteeMember::class);
    }
}

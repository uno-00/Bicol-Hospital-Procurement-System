<?php

declare(strict_types=1);

namespace App\Models;

use App\Domain\Policy\PolicyVersionStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class LegalPolicy extends Model
{
    protected $fillable = [
        'code',
        'title',
        'status',
    ];

    /** @return HasMany<LegalPolicyVersion, $this> */
    public function versions(): HasMany
    {
        return $this->hasMany(LegalPolicyVersion::class);
    }

    public function activeVersion(): ?LegalPolicyVersion
    {
        return $this->versions()
            ->where('status', PolicyVersionStatus::Active->value)
            ->orderByDesc('version_number')
            ->first();
    }
}

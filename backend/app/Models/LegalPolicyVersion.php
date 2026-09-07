<?php

declare(strict_types=1);

namespace App\Models;

use App\Domain\Policy\PolicyVersionStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class LegalPolicyVersion extends Model
{
    protected $fillable = [
        'legal_policy_id',
        'version_number',
        'legal_source',
        'section_reference',
        'effective_from',
        'effective_to',
        'status',
        'activated_by',
        'activated_at',
        'record_version',
    ];

    protected function casts(): array
    {
        return [
            'effective_from' => 'date',
            'effective_to' => 'date',
            'activated_at' => 'datetime',
            'status' => PolicyVersionStatus::class,
        ];
    }

    /** @return BelongsTo<LegalPolicy, $this> */
    public function policy(): BelongsTo
    {
        return $this->belongsTo(LegalPolicy::class, 'legal_policy_id');
    }

    /** @return HasMany<LegalRule, $this> */
    public function rules(): HasMany
    {
        return $this->hasMany(LegalRule::class);
    }

    /** @return BelongsTo<User, $this> */
    public function activator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'activated_by');
    }
}

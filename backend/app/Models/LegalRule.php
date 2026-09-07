<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class LegalRule extends Model
{
    protected $fillable = [
        'legal_policy_version_id',
        'parameter',
        'value',
        'applicability',
    ];

    protected function casts(): array
    {
        return [
            'value' => 'array',
            'applicability' => 'array',
        ];
    }

    /** @return BelongsTo<LegalPolicyVersion, $this> */
    public function policyVersion(): BelongsTo
    {
        return $this->belongsTo(LegalPolicyVersion::class, 'legal_policy_version_id');
    }
}

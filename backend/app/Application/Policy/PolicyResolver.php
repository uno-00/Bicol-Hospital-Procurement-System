<?php

declare(strict_types=1);

namespace App\Application\Policy;

use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use DateTimeInterface;

final class PolicyResolver
{
    public function activeVersion(string $policyCode, DateTimeInterface $asOf): ?LegalPolicyVersion
    {
        $policy = LegalPolicy::query()->where('code', $policyCode)->first();

        if ($policy === null) {
            return null;
        }

        $asOfDate = $asOf->format('Y-m-d');

        return LegalPolicyVersion::query()
            ->where('legal_policy_id', $policy->id)
            ->whereNotNull('effective_from')
            ->where('effective_from', '<=', $asOfDate)
            ->where(function ($query) use ($asOfDate): void {
                $query->whereNull('effective_to')
                    ->orWhere('effective_to', '>=', $asOfDate);
            })
            ->orderByDesc('version_number')
            ->first();
    }

    public function ruleValue(string $policyCode, string $parameter, DateTimeInterface $asOf): mixed
    {
        $version = $this->activeVersion($policyCode, $asOf);

        if ($version === null) {
            return null;
        }

        $rule = $version->rules()->where('parameter', $parameter)->first();

        return $rule?->value;
    }
}

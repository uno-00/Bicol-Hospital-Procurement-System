<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Policy\PolicyResolver;
use App\Domain\Planning\RankingMethodRules;
use App\Domain\Policy\PolicyVersionStatus;
use App\Models\LegalPolicyVersion;
use App\Support\Clock;

final class PlanningPolicyReader
{
    public function __construct(
        private readonly PolicyResolver $policyResolver,
        private readonly Clock $clock,
    ) {}

    /** The policy version in force today, only if it was formally activated. */
    public function activeVersion(string $policyCode): ?LegalPolicyVersion
    {
        $version = $this->policyResolver->activeVersion($policyCode, $this->clock->now());

        if ($version === null || $version->status !== PolicyVersionStatus::Active) {
            return null;
        }

        return $version;
    }

    /** @return array<string, mixed> parameter => value */
    public function rules(LegalPolicyVersion $version): array
    {
        return $version->rules()
            ->get()
            ->mapWithKeys(static fn ($rule): array => [$rule->parameter => $rule->value])
            ->all();
    }

    public function rankingRules(LegalPolicyVersion $version): RankingMethodRules
    {
        return RankingMethodRules::fromRules($this->rules($version));
    }
}

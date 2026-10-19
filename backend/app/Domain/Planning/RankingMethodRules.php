<?php

declare(strict_types=1);

namespace App\Domain\Planning;

/**
 * The ranking methodology is open item 2 in docs/09-decision-register.md.
 * BRHMC has not said how projects are scored, how ties are handled, or
 * whether the HoPE may select out of ranking order. Those answers are
 * configured as rules on the `planning.ranking_method` legal policy.
 *
 * Every rule that is not configured falls back to the strictest reading:
 * no ties, no deviation from ranking order. Nothing here guesses a
 * scoring formula; ranks are recorded by an authorized person.
 */
final readonly class RankingMethodRules
{
    public const POLICY_CODE = 'planning.ranking_method';

    public const RULE_TIES_ALLOWED = 'ties_allowed';

    public const RULE_SCORE_REQUIRED = 'score_required';

    public const RULE_HOPE_MAY_DEVIATE = 'hope_may_deviate_from_order';

    public function __construct(
        public bool $tiesAllowed,
        public bool $scoreRequired,
        public bool $hopeMayDeviateFromOrder,
    ) {}

    /** @param  array<string, mixed>  $rules  parameter => decoded value */
    public static function fromRules(array $rules): self
    {
        return new self(
            tiesAllowed: ($rules[self::RULE_TIES_ALLOWED] ?? false) === true,
            scoreRequired: ($rules[self::RULE_SCORE_REQUIRED] ?? false) === true,
            hopeMayDeviateFromOrder: ($rules[self::RULE_HOPE_MAY_DEVIATE] ?? false) === true,
        );
    }

    /** @return array<string, bool> */
    public function toArray(): array
    {
        return [
            self::RULE_TIES_ALLOWED => $this->tiesAllowed,
            self::RULE_SCORE_REQUIRED => $this->scoreRequired,
            self::RULE_HOPE_MAY_DEVIATE => $this->hopeMayDeviateFromOrder,
        ];
    }
}

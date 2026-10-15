<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Application\Planning\PlanningPolicyReader;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;

/**
 * Placeholder for the "EPA" check applied at the Indicative APP stage.
 * EPA is open item 1 in docs/09-decision-register.md: no document says
 * what it means or what it checks, so this gate cannot evaluate anything.
 *
 * - No active `planning.epa` policy: BLOCK. The APP cannot be approved.
 * - Policy activated by BRHMC: OVERRIDE REQUIRED. An authorized person
 *   must confirm EPA compliance with a reason, which is recorded as gate
 *   evidence, until the actual rule is defined and implemented.
 *
 * It never passes silently.
 */
final class EpaRuleGate implements Gate
{
    public const CODE = 'planning.app.epa';

    public const POLICY_CODE = 'planning.epa';

    public function __construct(private readonly PlanningPolicyReader $policies) {}

    public function code(): string
    {
        return self::CODE;
    }

    public function evaluate(GateContext $context): GateEvaluation
    {
        $version = $this->policies->activeVersion(self::POLICY_CODE);

        if ($version === null) {
            return new GateEvaluation(
                gateCode: $this->code(),
                outcome: GateOutcome::Block,
                message: 'The EPA requirement is not yet defined by BRHMC (decision register, open item 1). The Indicative APP cannot be approved until it is configured.',
                details: ['policy_code' => self::POLICY_CODE, 'configured' => false],
            );
        }

        return new GateEvaluation(
            gateCode: $this->code(),
            outcome: GateOutcome::OverrideRequired,
            message: 'EPA compliance must be confirmed by an authorized user with a reason; the automated EPA rule is not implemented yet.',
            details: [
                'policy_code' => self::POLICY_CODE,
                'configured' => true,
                'legal_policy_version_id' => $version->id,
                'legal_source' => $version->legal_source,
            ],
        );
    }
}

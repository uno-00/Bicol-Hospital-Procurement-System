<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Application\Planning\PlanningPolicyReader;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;

/**
 * EPA at the Notice of Award stage (open item 1). Blocks while the EPA rule
 * is undefined; once BRHMC activates it, an authorised person confirms EPA
 * compliance by override with a reason. It never passes silently.
 */
final class AwardEpaGate implements Gate
{
    public function __construct(private readonly PlanningPolicyReader $policies) {}

    public function code(): string
    {
        return 'award.epa';
    }

    public function evaluate(GateContext $context): GateEvaluation
    {
        $version = $this->policies->activeVersion(EpaRuleGate::POLICY_CODE);

        if ($version === null) {
            return new GateEvaluation($this->code(), GateOutcome::Block, 'The EPA requirement is not yet defined by BRHMC (decision register, open item 1). The Notice of Award cannot be issued until it is configured.', ['policy_code' => EpaRuleGate::POLICY_CODE, 'configured' => false]);
        }

        return new GateEvaluation($this->code(), GateOutcome::OverrideRequired, 'EPA compliance must be confirmed by an authorized user with a reason before the Notice of Award.', ['policy_code' => EpaRuleGate::POLICY_CODE, 'legal_policy_version_id' => $version->id]);
    }
}

<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Application\Planning\PlanningPolicyReader;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;

/**
 * The Early Procurement Activities (EPA) check at Indicative APP approval.
 *
 * - No active `planning.epa` policy: BLOCK. The APP cannot be approved.
 * - Policy with `basis` = `irr_sec_12` (IRR of RA 12009, Sec. 12): ALLOW. EPA is
 *   not a condition of approving the Indicative APP; approval is what allows EPA
 *   to start (Sec. 12.2). The conditions of Sec. 12.4 are checked at the Notice
 *   of Award (AwardEpaGate).
 * - Any other active policy: OVERRIDE REQUIRED. An authorized person confirms
 *   EPA compliance with a reason, recorded as gate evidence.
 *
 * It never passes silently: the allow carries the legal source.
 */
final class EpaRuleGate implements Gate
{
    public const CODE = 'planning.app.epa';

    public const POLICY_CODE = 'planning.epa';

    /** The `basis` rule value that applies Sec. 12 of the IRR. */
    public const IRR_BASIS = 'irr_sec_12';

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
                message: 'The EPA requirement is not configured (decision register, open item 1). The Indicative APP cannot be approved until it is configured.',
                details: ['policy_code' => self::POLICY_CODE, 'configured' => false],
            );
        }

        if (($this->policies->rules($version)['basis'] ?? null) === self::IRR_BASIS) {
            return new GateEvaluation(
                gateCode: $this->code(),
                outcome: GateOutcome::Allow,
                message: 'EPA may be conducted once the HoPE approves the Indicative APP (IRR of RA 12009, Sec. 12.2). The award conditions of Sec. 12.4 are checked at the Notice of Award.',
                details: ['policy_code' => self::POLICY_CODE, 'legal_policy_version_id' => $version->id, 'legal_source' => $version->legal_source],
            );
        }

        return new GateEvaluation(
            gateCode: $this->code(),
            outcome: GateOutcome::OverrideRequired,
            message: 'EPA compliance must be confirmed by an authorized user with a reason; the automated EPA rule is not configured.',
            details: [
                'policy_code' => self::POLICY_CODE,
                'configured' => true,
                'legal_policy_version_id' => $version->id,
                'legal_source' => $version->legal_source,
            ],
        );
    }
}

<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;

final class AllowGate implements Gate
{
    public function code(): string
    {
        return 'platform.probe.allow';
    }

    public function evaluate(GateContext $context): GateEvaluation
    {
        return new GateEvaluation(
            gateCode: $this->code(),
            outcome: GateOutcome::Allow,
            message: 'Probe gate passed.',
        );
    }
}

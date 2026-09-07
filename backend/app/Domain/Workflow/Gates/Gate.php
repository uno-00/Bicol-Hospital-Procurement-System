<?php

declare(strict_types=1);

namespace App\Domain\Workflow\Gates;

use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;

interface Gate
{
    public function code(): string;

    public function evaluate(GateContext $context): GateEvaluation;
}

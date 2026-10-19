<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Application\Budget\FinalPpmpService;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;
use App\Models\FinalPpmp;

/** A Final PPMP stays within the division's allocation, in total and on every fund. */
final class FinalPpmpWithinAllocationGate implements Gate
{
    public function __construct(private readonly FinalPpmpService $finalPpmps) {}

    public function code(): string
    {
        return 'budget.final_ppmp.within_allocation';
    }

    public function evaluate(GateContext $context): GateEvaluation
    {
        if ($context->instance->entity_type !== 'final_ppmp') {
            return new GateEvaluation($this->code(), GateOutcome::Allow, 'Not applicable.');
        }

        $ppmp = FinalPpmp::query()->find($context->instance->entity_id);

        if ($ppmp === null) {
            return new GateEvaluation($this->code(), GateOutcome::Block, 'The Final PPMP could not be found.');
        }

        $problems = $this->finalPpmps->problems($ppmp);

        return $problems === []
            ? new GateEvaluation($this->code(), GateOutcome::Allow, "Within the division's allocation.")
            : new GateEvaluation($this->code(), GateOutcome::Block, implode(' ', $problems), ['problems' => $problems]);
    }
}

<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Application\Budget\AllocationService;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;
use App\Models\FundAllocation;

/** An allocation draws only recorded funds and never more than they have left. */
final class AllocationLinesValidGate implements Gate
{
    public function __construct(private readonly AllocationService $allocations) {}

    public function code(): string
    {
        return 'budget.allocation.lines_valid';
    }

    public function evaluate(GateContext $context): GateEvaluation
    {
        if ($context->instance->entity_type !== 'fund_allocation') {
            return new GateEvaluation($this->code(), GateOutcome::Allow, 'Not applicable.');
        }

        $allocation = FundAllocation::query()->find($context->instance->entity_id);

        if ($allocation === null) {
            return new GateEvaluation($this->code(), GateOutcome::Block, 'The allocation could not be found.');
        }

        $problems = $this->allocations->problems($allocation);

        return $problems === []
            ? new GateEvaluation($this->code(), GateOutcome::Allow, "Within the funds' unallocated balances.")
            : new GateEvaluation($this->code(), GateOutcome::Block, implode(' ', $problems), ['problems' => $problems]);
    }
}

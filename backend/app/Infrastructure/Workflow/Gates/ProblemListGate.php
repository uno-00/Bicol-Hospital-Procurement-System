<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;
use Closure;

/**
 * A gate that asks a service for the problems standing in the way: none
 * means Allow, any means Block with every problem listed. Used for the
 * Phase 2.5 and Phase 3 gates, each built in ProcurementGates.
 */
final class ProblemListGate implements Gate
{
    /** @param  Closure(GateContext): list<string>  $problems */
    public function __construct(
        private readonly string $code,
        private readonly string $entityType,
        private readonly string $allowMessage,
        private readonly Closure $problems,
    ) {}

    public function code(): string
    {
        return $this->code;
    }

    public function evaluate(GateContext $context): GateEvaluation
    {
        if ($context->instance->entity_type !== $this->entityType) {
            return new GateEvaluation($this->code, GateOutcome::Allow, 'Not applicable.');
        }

        $problems = ($this->problems)($context);

        return $problems === []
            ? new GateEvaluation($this->code, GateOutcome::Allow, $this->allowMessage)
            : new GateEvaluation($this->code, GateOutcome::Block, implode(' ', $problems), ['problems' => $problems]);
    }
}

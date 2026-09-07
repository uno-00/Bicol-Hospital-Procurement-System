<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Domain\Planning\BudgetCallStatus;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;
use App\Models\ProjectProposal;

final class BudgetCallOpenGate implements Gate
{
    public function code(): string
    {
        return 'planning.budget_call.open';
    }

    public function evaluate(GateContext $context): GateEvaluation
    {
        if ($context->instance->entity_type !== 'project_proposal') {
            return new GateEvaluation(
                gateCode: $this->code(),
                outcome: GateOutcome::Allow,
                message: 'Not a project proposal; gate skipped.',
            );
        }

        $proposal = ProjectProposal::query()
            ->with('budgetCall')
            ->where('id', $context->instance->entity_id)
            ->first();

        if ($proposal === null || $proposal->budgetCall === null) {
            return new GateEvaluation(
                gateCode: $this->code(),
                outcome: GateOutcome::Block,
                message: 'The linked Budget Call could not be found.',
            );
        }

        if ($proposal->budgetCall->status !== BudgetCallStatus::Open->value) {
            return new GateEvaluation(
                gateCode: $this->code(),
                outcome: GateOutcome::Block,
                message: 'Proposals can only be submitted while the Budget Call is open.',
            );
        }

        return new GateEvaluation(
            gateCode: $this->code(),
            outcome: GateOutcome::Allow,
            message: 'Budget Call is open.',
        );
    }
}

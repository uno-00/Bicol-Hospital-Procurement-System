<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Domain\Planning\ProposalCompletenessChecker;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;
use App\Models\ProjectProposal;

final class ProposalSubmissionReadyGate implements Gate
{
    public function __construct(
        private readonly ProposalCompletenessChecker $completenessChecker,
    ) {}

    public function code(): string
    {
        return 'planning.proposal.submission_ready';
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

        if (! in_array($context->transitionCode, ['submit'], true)) {
            return new GateEvaluation(
                gateCode: $this->code(),
                outcome: GateOutcome::Allow,
                message: 'Submission readiness is only checked on submit.',
            );
        }

        $proposal = ProjectProposal::query()
            ->with(['items', 'yearAmounts', 'planningSections.documentArtifact.latestVersion'])
            ->where('id', $context->instance->entity_id)
            ->first();

        if ($proposal === null) {
            return new GateEvaluation(
                gateCode: $this->code(),
                outcome: GateOutcome::Block,
                message: 'The project proposal could not be found.',
            );
        }

        $missing = $this->completenessChecker->missingItems($proposal);

        if ($missing !== []) {
            return new GateEvaluation(
                gateCode: $this->code(),
                outcome: GateOutcome::Block,
                message: 'Required proposal information or planning sections are incomplete.',
                details: ['missing_items' => $missing],
            );
        }

        return new GateEvaluation(
            gateCode: $this->code(),
            outcome: GateOutcome::Allow,
            message: 'Proposal is ready for submission.',
        );
    }
}

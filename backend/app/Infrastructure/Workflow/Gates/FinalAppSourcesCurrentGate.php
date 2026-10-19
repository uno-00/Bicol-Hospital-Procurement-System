<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Application\Budget\FinalAppService;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;
use App\Models\FinalApp;

/** Every source of a Final APP is still its division's current approved Final PPMP. */
final class FinalAppSourcesCurrentGate implements Gate
{
    public function __construct(private readonly FinalAppService $finalApps) {}

    public function code(): string
    {
        return 'budget.final_app.sources_current';
    }

    public function evaluate(GateContext $context): GateEvaluation
    {
        if ($context->instance->entity_type !== 'final_app') {
            return new GateEvaluation($this->code(), GateOutcome::Allow, 'Not applicable.');
        }

        $app = FinalApp::query()->find($context->instance->entity_id);

        if ($app === null) {
            return new GateEvaluation($this->code(), GateOutcome::Block, 'The Final APP could not be found.');
        }

        return $this->finalApps->sourcesCurrent($app)
            ? new GateEvaluation($this->code(), GateOutcome::Allow, 'Every source is a current approved Final PPMP.')
            : new GateEvaluation($this->code(), GateOutcome::Block, 'A source Final PPMP was revised after this APP was consolidated. Consolidate a new version.');
    }
}

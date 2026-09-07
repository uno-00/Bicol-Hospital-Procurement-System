<?php

declare(strict_types=1);

namespace App\Domain\Workflow;

enum GateOutcome: string
{
    case Allow = 'allow';
    case Warn = 'warn';
    case Block = 'block';
    case OverrideRequired = 'override_required';
}

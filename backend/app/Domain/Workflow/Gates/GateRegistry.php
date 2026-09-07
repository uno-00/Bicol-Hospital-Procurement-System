<?php

declare(strict_types=1);

namespace App\Domain\Workflow\Gates;

use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Support\Api\Exceptions\BusinessValidationException;

final class GateRegistry
{
    /** @var array<string, Gate> */
    private array $gates = [];

    public function register(Gate $gate): void
    {
        $this->gates[$gate->code()] = $gate;
    }

    public function get(string $code): Gate
    {
        if (! isset($this->gates[$code])) {
            throw new BusinessValidationException(
                'GATE_UNKNOWN',
                'The configured gate is not registered.',
                ['gate' => ["Unknown gate [{$code}]."]],
            );
        }

        return $this->gates[$code];
    }

    /** @param  list<string>  $codes */
    public function evaluateAll(array $codes, GateContext $context): array
    {
        $results = [];

        foreach ($codes as $code) {
            $results[] = $this->get($code)->evaluate($context);
        }

        return $results;
    }
}

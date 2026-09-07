<?php

declare(strict_types=1);

namespace App\Domain\Workflow;

use App\Support\Api\Exceptions\BusinessValidationException;

final class WorkflowDefinitionSchema
{
    /** @param  list<TransitionDefinition>  $transitions */
    public function __construct(
        public string $initialState,
        public array $transitions,
    ) {}

    /** @param  array<string, mixed>  $raw */
    public static function fromArray(array $raw): self
    {
        $transitions = array_map(
            fn (array $transition): TransitionDefinition => TransitionDefinition::fromArray($transition),
            $raw['transitions'] ?? [],
        );

        return new self(
            initialState: (string) $raw['initial_state'],
            transitions: $transitions,
        );
    }

    public function transition(string $code): TransitionDefinition
    {
        foreach ($this->transitions as $transition) {
            if ($transition->code === $code) {
                return $transition;
            }
        }

        throw new BusinessValidationException(
            'TRANSITION_UNKNOWN',
            'The requested transition is not defined for this workflow.',
            ['transition' => ['Unknown transition code.']],
        );
    }

    /** @return list<TransitionDefinition> */
    public function transitionsFrom(string $state): array
    {
        return array_values(array_filter(
            $this->transitions,
            fn (TransitionDefinition $transition): bool => $transition->from === $state,
        ));
    }
}

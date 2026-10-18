<?php

declare(strict_types=1);

namespace App\Domain\Workflow;

final readonly class TransitionDefinition
{
    /** @param  list<string>  $gates */
    public function __construct(
        public string $code,
        public string $from,
        public string $to,
        public string $permission,
        public array $gates = [],
        public ?string $assignmentRole = null,
        /** @var list<string> */
        public array $forbidsSameActorAfter = [],
        public bool $reasonRequired = false,
    ) {}

    /** @param  array<string, mixed>  $raw */
    public static function fromArray(array $raw): self
    {
        return new self(
            code: (string) $raw['code'],
            from: (string) $raw['from'],
            to: (string) $raw['to'],
            permission: (string) $raw['permission'],
            gates: array_values($raw['gates'] ?? []),
            assignmentRole: isset($raw['assignment_role']) ? (string) $raw['assignment_role'] : null,
            forbidsSameActorAfter: array_values($raw['forbids_same_actor_after'] ?? []),
            reasonRequired: ($raw['reason_required'] ?? false) === true,
        );
    }
}

<?php

declare(strict_types=1);

namespace App\Domain\Audit;

final readonly class AuditRecord
{
    /**
     * @param  array<string, mixed>|null  $oldData
     * @param  array<string, mixed>|null  $newData
     */
    public function __construct(
        public string $actorType,
        public ?string $actorId,
        public string $action,
        public string $entityType,
        public string $entityId,
        public ?int $officeId = null,
        public ?array $oldData = null,
        public ?array $newData = null,
        public ?string $reason = null,
        public ?string $requestId = null,
    ) {}
}

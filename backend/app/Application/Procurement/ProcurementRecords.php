<?php

declare(strict_types=1);

namespace App\Application\Procurement;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use App\Models\SupplierAccount;
use App\Models\User;
use App\Models\WorkflowDefinition;
use App\Models\WorkflowInstance;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Ulid;
use Illuminate\Database\Eloquent\Model;

/** Shared plumbing for the Phase 2.5 and Phase 3 services: workflows, audit, versions. */
final class ProcurementRecords
{
    public function __construct(private readonly AuditEventRecorder $auditRecorder) {}

    public function startWorkflow(string $code, string $entityType, string $entityId, int $officeId): WorkflowInstance
    {
        $definition = WorkflowDefinition::query()->where('code', $code)->where('status', 'active')->orderByDesc('version')->firstOrFail();

        return WorkflowInstance::query()->create([
            'id' => Ulid::generate()->toString(),
            'workflow_definition_id' => $definition->id,
            'definition_version' => $definition->version,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'current_state' => $definition->schema()->initialState,
            'office_id' => $officeId,
            'record_version' => 1,
        ]);
    }

    /**
     * @param  array<string, mixed>|null  $old
     * @param  array<string, mixed>|null  $new
     */
    public function audit(User|SupplierAccount|null $actor, string $action, string $entityType, string $entityId, ?int $officeId, ?array $old, ?array $new, ?string $reason, ?string $requestId): void
    {
        $this->auditRecorder->record(new AuditRecord(
            actorType: match (true) {
                $actor instanceof User => 'internal_user',
                $actor instanceof SupplierAccount => 'supplier',
                default => 'public',
            },
            actorId: $actor === null ? null : (string) $actor->id,
            action: $action,
            entityType: $entityType,
            entityId: $entityId,
            officeId: $officeId,
            oldData: $old,
            newData: $new,
            reason: $reason,
            requestId: $requestId,
        ));
    }

    /** Checks If-Match against the record and bumps its version. */
    public function bump(Model $record, ?string $ifMatch): void
    {
        if ($ifMatch !== null) {
            OptimisticLock::assertMatch((int) $record->getAttribute('record_version'), $ifMatch);
        }

        $record->setAttribute('record_version', (int) $record->getAttribute('record_version') + 1);
    }

    /**
     * Goods, Infrastructure or Consulting Services, from the plan category, as the PPMP form names
     * column 2: "infrastructure" is Infrastructure, "consult" is Consulting Services, the rest Goods.
     */
    public static function kindOf(?string $category): string
    {
        $category = (string) $category;

        return preg_match('/infrastructure/i', $category) ? 'infrastructure' : (preg_match('/consult/i', $category) ? 'consulting' : 'goods');
    }

    public static function money(string|int|float|null $value): string
    {
        return bcadd((string) ($value ?? '0'), '0', 2);
    }
}

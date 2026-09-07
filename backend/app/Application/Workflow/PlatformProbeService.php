<?php

declare(strict_types=1);

namespace App\Application\Workflow;

use App\Models\PlatformProbeRecord;
use App\Models\WorkflowDefinition;
use App\Models\WorkflowInstance;
use App\Support\Ulid;

final class PlatformProbeService
{
    public function __construct(
        private readonly PermittedTransitionResolver $permittedTransitionResolver,
    ) {}

    /** @return array{probe: PlatformProbeRecord, instance: WorkflowInstance, permitted_actions: list<array<string, mixed>>} */
    public function create(string $title, ?int $officeId, int $createdBy): array
    {
        $definition = WorkflowDefinition::query()
            ->where('code', 'platform.probe')
            ->where('status', 'active')
            ->orderByDesc('version')
            ->firstOrFail();

        $schema = $definition->schema();
        $probeId = Ulid::generate();
        $instanceId = Ulid::generate();

        $instance = WorkflowInstance::query()->create([
            'id' => $instanceId->toString(),
            'workflow_definition_id' => $definition->id,
            'definition_version' => $definition->version,
            'entity_type' => 'platform_probe',
            'entity_id' => $probeId->toString(),
            'current_state' => $schema->initialState,
            'office_id' => $officeId,
            'record_version' => 1,
        ]);

        $probe = PlatformProbeRecord::query()->create([
            'id' => $probeId->toString(),
            'workflow_instance_id' => $instance->id,
            'title' => $title,
            'office_id' => $officeId,
            'created_by' => $createdBy,
        ]);

        $actor = \App\Models\User::query()->findOrFail($createdBy);

        return [
            'probe' => $probe,
            'instance' => $instance,
            'permitted_actions' => $this->permittedTransitionResolver->resolve(
                $instance,
                $actor,
                $definition->schema(),
            ),
        ];
    }

    public function find(string $probeId): PlatformProbeRecord
    {
        return PlatformProbeRecord::query()
            ->with('workflowInstance.definition')
            ->findOrFail($probeId);
    }
}

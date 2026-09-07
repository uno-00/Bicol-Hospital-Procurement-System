<?php

declare(strict_types=1);

namespace App\Application\Document;

use App\Application\Workflow\PermittedTransitionResolver;
use App\Models\DocumentArtifact;
use App\Models\PlatformDocumentProbe;
use App\Models\WorkflowDefinition;
use App\Models\WorkflowInstance;
use App\Support\Ulid;

final class PlatformDocumentProbeService
{
    public function __construct(
        private readonly PermittedTransitionResolver $permittedTransitionResolver,
    ) {}

    /** @return array{probe: PlatformDocumentProbe, artifact: DocumentArtifact, instance: WorkflowInstance, permitted_actions: list<array<string, mixed>>} */
    public function create(string $title, ?int $officeId, int $createdBy): array
    {
        $definition = WorkflowDefinition::query()
            ->where('code', 'platform.document')
            ->where('status', 'active')
            ->orderByDesc('version')
            ->firstOrFail();

        $schema = $definition->schema();
        $probeId = Ulid::generate();
        $artifactId = Ulid::generate();
        $instanceId = Ulid::generate();

        $artifact = DocumentArtifact::query()->create([
            'id' => $artifactId->toString(),
            'owner_type' => 'platform_document_probe',
            'owner_id' => $probeId->toString(),
            'document_type' => 'platform.probe',
            'classification' => 'internal',
            'title' => $title,
            'office_id' => $officeId,
            'record_version' => 1,
        ]);

        $instance = WorkflowInstance::query()->create([
            'id' => $instanceId->toString(),
            'workflow_definition_id' => $definition->id,
            'definition_version' => $definition->version,
            'entity_type' => 'platform_document_probe',
            'entity_id' => $probeId->toString(),
            'current_state' => $schema->initialState,
            'office_id' => $officeId,
            'record_version' => 1,
        ]);

        $probe = PlatformDocumentProbe::query()->create([
            'id' => $probeId->toString(),
            'document_artifact_id' => $artifact->id,
            'workflow_instance_id' => $instance->id,
            'title' => $title,
            'office_id' => $officeId,
            'created_by' => $createdBy,
        ]);

        $actor = \App\Models\User::query()->findOrFail($createdBy);

        return [
            'probe' => $probe,
            'artifact' => $artifact,
            'instance' => $instance,
            'permitted_actions' => $this->permittedTransitionResolver->resolve(
                $instance,
                $actor,
                $definition->schema(),
            ),
        ];
    }

    public function find(string $probeId): PlatformDocumentProbe
    {
        return PlatformDocumentProbe::query()
            ->with([
                'documentArtifact.latestVersion',
                'documentArtifact.versions',
                'workflowInstance.definition',
            ])
            ->findOrFail($probeId);
    }
}

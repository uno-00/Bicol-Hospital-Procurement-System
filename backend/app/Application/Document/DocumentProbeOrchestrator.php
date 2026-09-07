<?php

declare(strict_types=1);

namespace App\Application\Document;

use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Domain\Workflow\TransitionCommand;
use App\Models\DocumentVersion;
use App\Models\PlatformDocumentProbe;
use App\Models\User;
use App\Models\WorkflowInstance;
use Illuminate\Support\Facades\DB;

final class DocumentProbeOrchestrator
{
    public function __construct(
        private readonly DocumentVersionService $documents,
        private readonly WorkflowTransitionPipeline $workflow,
    ) {}

    /** @return array{version: DocumentVersion, workflow: WorkflowInstance, permitted_actions: list<array<string, mixed>>} */
    public function submit(
        PlatformDocumentProbe $probe,
        DocumentVersion $version,
        User $actor,
        ?string $requestId,
        ?string $versionIfMatch,
        ?string $workflowIfMatch,
    ): array {
        return DB::transaction(function () use ($probe, $version, $actor, $requestId, $versionIfMatch, $workflowIfMatch): array {
            $probe->load('workflowInstance');
            $transition = $probe->workflowInstance->current_state === 'approved'
                ? 'submit_revision'
                : 'submit';

            $workflowResult = $this->workflow->execute($probe->workflowInstance, new TransitionCommand(
                transitionCode: $transition,
                actor: $actor,
                requestId: $requestId,
                ifMatchHeader: $workflowIfMatch,
            ));

            $updatedVersion = $this->documents->submitForApproval(
                version: $version,
                actor: $actor,
                requestId: $requestId,
                ifMatchHeader: $versionIfMatch,
            );

            return [
                'version' => $updatedVersion,
                'workflow' => $workflowResult['instance'],
                'permitted_actions' => $workflowResult['permitted_actions'],
            ];
        });
    }

    /** @return array{version: DocumentVersion, workflow: WorkflowInstance, permitted_actions: list<array<string, mixed>>} */
    public function approve(
        PlatformDocumentProbe $probe,
        DocumentVersion $version,
        User $actor,
        ?string $requestId,
        ?string $versionIfMatch,
        ?string $workflowIfMatch,
    ): array {
        return DB::transaction(function () use ($probe, $version, $actor, $requestId, $versionIfMatch, $workflowIfMatch): array {
            $workflowResult = $this->workflow->execute($probe->workflowInstance, new TransitionCommand(
                transitionCode: 'approve',
                actor: $actor,
                requestId: $requestId,
                ifMatchHeader: $workflowIfMatch,
            ));

            $updatedVersion = $this->documents->approve(
                version: $version,
                actor: $actor,
                requestId: $requestId,
                ifMatchHeader: $versionIfMatch,
            );

            return [
                'version' => $updatedVersion,
                'workflow' => $workflowResult['instance'],
                'permitted_actions' => $workflowResult['permitted_actions'],
            ];
        });
    }
}

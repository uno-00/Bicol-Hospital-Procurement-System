<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Document;

use App\Application\Document\DocumentProbeOrchestrator;
use App\Application\Document\DocumentVersionService;
use App\Application\Document\PlatformDocumentProbeService;
use App\Application\Workflow\PermittedTransitionResolver;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\DocumentAccessEvent;
use App\Models\DocumentVersion;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class PlatformDocumentProbeController extends Controller
{
    public function store(Request $request, PlatformDocumentProbeService $probes): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'office_id' => ['nullable', 'integer', 'exists:offices,id'],
        ]);

        $result = $probes->create(
            title: $validated['title'],
            officeId: $validated['office_id'] ?? $user->office_id,
            createdBy: $user->id,
        );

        return ApiResponse::data($this->probePayload(
            $result['probe'],
            $result['artifact'],
            $result['instance'],
            $result['permitted_actions'],
        ), status: 201);
    }

    public function show(
        string $probe,
        Request $request,
        PlatformDocumentProbeService $probes,
        PermittedTransitionResolver $resolver,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $record = $probes->find($probe);
        $instance = $record->workflowInstance;
        $definition = $instance->definition;

        return ApiResponse::data($this->probePayload(
            $record,
            $record->documentArtifact,
            $instance,
            $resolver->resolve($instance, $user, $definition->schema()),
        ));
    }

    public function uploadVersion(
        string $probe,
        Request $request,
        PlatformDocumentProbeService $probes,
        DocumentVersionService $documents,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'file' => ['required', 'file'],
            'supersede_reason' => ['nullable', 'string', 'max:2000'],
        ]);

        $record = $probes->find($probe);

        $version = $documents->upload(
            artifact: $record->documentArtifact,
            file: $validated['file'],
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            supersedeReason: $validated['supersede_reason'] ?? null,
        );

        return ApiResponse::data([
            'probe_id' => $record->id,
            'version' => $this->versionPayload($version),
        ], status: 201);
    }

    public function submit(
        string $probe,
        Request $request,
        PlatformDocumentProbeService $probes,
        DocumentProbeOrchestrator $orchestrator,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $record = $probes->find($probe);
        $version = $record->documentArtifact->latestVersion;

        if ($version === null) {
            abort(422, 'No document version exists to submit.');
        }

        $result = $orchestrator->submit(
            probe: $record,
            version: $version,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            versionIfMatch: $request->header('If-Match'),
            workflowIfMatch: $request->header('X-Workflow-If-Match'),
        );

        return ApiResponse::data([
            'probe_id' => $record->id,
            'version' => $this->versionPayload($result['version']),
            'workflow' => [
                'current_state' => $result['workflow']->current_state,
                'record_version' => $result['workflow']->record_version,
                'permitted_actions' => $result['permitted_actions'],
            ],
        ]);
    }

    public function approve(
        string $probe,
        Request $request,
        PlatformDocumentProbeService $probes,
        DocumentProbeOrchestrator $orchestrator,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $record = $probes->find($probe);
        $version = $record->documentArtifact->latestVersion;

        if ($version === null) {
            abort(422, 'No document version exists to approve.');
        }

        $result = $orchestrator->approve(
            probe: $record,
            version: $version,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            versionIfMatch: $request->header('If-Match'),
            workflowIfMatch: $request->header('X-Workflow-If-Match'),
        );

        return ApiResponse::data([
            'probe_id' => $record->id,
            'version' => $this->versionPayload($result['version']),
            'workflow' => [
                'current_state' => $result['workflow']->current_state,
                'record_version' => $result['workflow']->record_version,
                'permitted_actions' => $result['permitted_actions'],
            ],
        ]);
    }

    public function download(
        string $probe,
        string $version,
        Request $request,
        PlatformDocumentProbeService $probes,
        DocumentVersionService $documents,
    ): Response {
        /** @var User $user */
        $user = $request->user();

        $record = $probes->find($probe);
        $documentVersion = DocumentVersion::query()
            ->where('document_artifact_id', $record->document_artifact_id)
            ->whereKey($version)
            ->firstOrFail();

        $file = $documents->download(
            version: $documentVersion,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return response($file['contents'], 200, [
            'Content-Type' => $file['mime_type'],
            'Content-Disposition' => 'attachment; filename="'.$file['filename'].'"',
        ]);
    }

    public function accessEvents(string $probe, string $version, PlatformDocumentProbeService $probes): JsonResponse
    {
        $record = $probes->find($probe);

        $events = DocumentAccessEvent::query()
            ->whereHas('version', fn ($query) => $query
                ->where('document_artifact_id', $record->document_artifact_id)
                ->whereKey($version))
            ->orderByDesc('occurred_at')
            ->get()
            ->map(fn (DocumentAccessEvent $event): array => [
                'actor_type' => $event->actor_type,
                'actor_id' => $event->actor_id,
                'action' => $event->action,
                'occurred_at' => $event->occurred_at->toAtomString(),
            ]);

        return ApiResponse::data($events->all());
    }

    /** @param  list<array<string, mixed>>  $permittedActions */
    private function probePayload(
        \App\Models\PlatformDocumentProbe $probe,
        \App\Models\DocumentArtifact $artifact,
        \App\Models\WorkflowInstance $instance,
        array $permittedActions,
    ): array {
        return [
            'id' => $probe->id,
            'title' => $probe->title,
            'office_id' => $probe->office_id,
            'document' => [
                'artifact_id' => $artifact->id,
                'record_version' => $artifact->record_version,
                'versions' => $artifact->versions
                    ->sortBy('version_number')
                    ->map(fn (DocumentVersion $version): array => $this->versionPayload($version))
                    ->values()
                    ->all(),
            ],
            'workflow' => [
                'instance_id' => $instance->id,
                'current_state' => $instance->current_state,
                'record_version' => $instance->record_version,
                'permitted_actions' => $permittedActions,
            ],
        ];
    }

    /** @return array<string, mixed> */
    private function versionPayload(DocumentVersion $version): array
    {
        return [
            'id' => $version->id,
            'version_number' => $version->version_number,
            'status' => $version->status->value,
            'scan_result' => $version->scan_result,
            'original_filename' => $version->original_filename,
            'mime_type' => $version->mime_type,
            'size_bytes' => $version->size_bytes,
            'file_hash' => $version->file_hash,
            'record_version' => $version->record_version,
            'approved_at' => $version->approved_at?->toAtomString(),
        ];
    }
}

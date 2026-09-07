<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\PlanningSectionService;
use App\Application\Planning\ProjectProposalService;
use App\Domain\Planning\PlanningSectionType;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PlanningSectionController extends Controller
{
    public function update(
        string $proposal,
        string $sectionType,
        Request $request,
        ProjectProposalService $proposals,
        PlanningSectionService $sections,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'content' => ['nullable', 'array'],
        ]);

        $section = $sections->updateContent(
            proposal: $proposals->find($proposal),
            sectionType: PlanningSectionType::from($sectionType),
            content: $validated['content'] ?? null,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data($this->sectionPayload($section));
    }

    public function uploadDocument(
        string $proposal,
        string $sectionType,
        Request $request,
        ProjectProposalService $proposals,
        PlanningSectionService $sections,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'supersede_reason' => ['nullable', 'string', 'max:2000'],
        ]);

        $section = $sections->uploadDocument(
            proposal: $proposals->find($proposal),
            sectionType: PlanningSectionType::from($sectionType),
            file: $validated['file'],
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
            supersedeReason: $validated['supersede_reason'] ?? null,
        );

        return ApiResponse::data($this->sectionPayload($section), status: 201);
    }

    public function completeness(
        string $proposal,
        ProjectProposalService $proposals,
        PlanningSectionService $sections,
    ): JsonResponse {
        $record = $proposals->find($proposal);
        $missing = $sections->missingItems($record);

        return ApiResponse::data([
            'proposal_id' => $record->id,
            'is_complete' => $missing === [],
            'missing_items' => $missing,
        ]);
    }

    /** @return array<string, mixed> */
    private function sectionPayload(\App\Models\ProposalPlanningSection $section): array
    {
        $section->loadMissing('documentArtifact.latestVersion');

        return [
            'id' => $section->id,
            'section_type' => $section->section_type,
            'content' => $section->content,
            'status' => $section->status,
            'record_version' => $section->record_version,
            'document_artifact_id' => $section->document_artifact_id,
            'document' => $section->documentArtifact === null ? null : [
                'artifact_id' => $section->documentArtifact->id,
                'latest_version' => $section->documentArtifact->latestVersion === null ? null : [
                    'id' => $section->documentArtifact->latestVersion->id,
                    'version_number' => $section->documentArtifact->latestVersion->version_number,
                    'status' => $section->documentArtifact->latestVersion->status,
                    'original_filename' => $section->documentArtifact->latestVersion->original_filename,
                ],
            ],
        ];
    }
}

<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Document\DocumentVersionService;
use App\Application\Identity\AuthorizationPipeline;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\PlanningSectionType;
use App\Domain\Planning\ProposalCompletenessChecker;
use App\Models\DocumentArtifact;
use App\Models\ProjectProposal;
use App\Models\ProposalPlanningSection;
use App\Models\User;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

final class PlanningSectionService
{
    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly DocumentVersionService $documentVersionService,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly ProposalCompletenessChecker $completenessChecker,
    ) {}

    /**
     * @param  array<string, mixed>|null  $content
     */
    public function updateContent(
        ProjectProposal $proposal,
        PlanningSectionType $sectionType,
        ?array $content,
        User $actor,
        ?string $requestId,
        ?string $ifMatchHeader,
    ): ProposalPlanningSection {
        $this->assertEditable($proposal);
        $this->authorizeSection($actor, $sectionType, $proposal->office_id);

        return DB::transaction(function () use ($proposal, $sectionType, $content, $actor, $requestId, $ifMatchHeader): ProposalPlanningSection {
            $section = ProposalPlanningSection::query()
                ->where('project_proposal_id', $proposal->id)
                ->where('section_type', $sectionType->value)
                ->lockForUpdate()
                ->firstOrFail();

            OptimisticLock::assertMatch((int) $section->record_version, $ifMatchHeader);

            $section->content = $content;
            $section->record_version = (int) $section->record_version + 1;
            $section->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.section.updated',
                entityType: 'proposal_planning_section',
                entityId: (string) $section->id,
                officeId: $proposal->office_id,
                newData: [
                    'project_proposal_id' => $proposal->id,
                    'section_type' => $sectionType->value,
                ],
                requestId: $requestId,
            ));

            return $section->refresh();
        });
    }

    public function uploadDocument(
        ProjectProposal $proposal,
        PlanningSectionType $sectionType,
        UploadedFile $file,
        User $actor,
        ?string $requestId,
        ?string $ifMatchHeader,
        ?string $supersedeReason = null,
    ): ProposalPlanningSection {
        $this->assertEditable($proposal);
        $this->authorizeSection($actor, $sectionType, $proposal->office_id);

        return DB::transaction(function () use (
            $proposal,
            $sectionType,
            $file,
            $actor,
            $requestId,
            $ifMatchHeader,
            $supersedeReason,
        ): ProposalPlanningSection {
            $section = ProposalPlanningSection::query()
                ->where('project_proposal_id', $proposal->id)
                ->where('section_type', $sectionType->value)
                ->lockForUpdate()
                ->firstOrFail();

            OptimisticLock::assertMatch((int) $section->record_version, $ifMatchHeader);

            if ($section->document_artifact_id === null) {
                $artifact = DocumentArtifact::query()->create([
                    'id' => Ulid::generate()->toString(),
                    'owner_type' => 'proposal_planning_section',
                    'owner_id' => (string) $section->id,
                    'document_type' => 'planning.'.$sectionType->value,
                    'classification' => 'internal',
                    'title' => sprintf('%s — %s', $proposal->business_number, $sectionType->value),
                    'office_id' => $proposal->office_id,
                    'record_version' => 1,
                ]);

                $section->document_artifact_id = $artifact->id;
                $section->record_version = (int) $section->record_version + 1;
                $section->save();
            } else {
                $artifact = DocumentArtifact::query()->findOrFail($section->document_artifact_id);
            }

            $this->documentVersionService->upload(
                artifact: $artifact,
                file: $file,
                actor: $actor,
                requestId: $requestId,
                supersedeReason: $supersedeReason,
            );

            $section->record_version = (int) $section->record_version + 1;
            $section->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.section.document_uploaded',
                entityType: 'proposal_planning_section',
                entityId: (string) $section->id,
                officeId: $proposal->office_id,
                newData: [
                    'project_proposal_id' => $proposal->id,
                    'section_type' => $sectionType->value,
                    'document_artifact_id' => $artifact->id,
                ],
                requestId: $requestId,
            ));

            return $section->load('documentArtifact.latestVersion');
        });
    }

    /** @return list<string> */
    public function missingItems(ProjectProposal $proposal): array
    {
        return $this->completenessChecker->missingItems($proposal);
    }

    private function assertEditable(ProjectProposal $proposal): void
    {
        $proposal->loadMissing('workflowInstance');
        $state = $proposal->workflowInstance->current_state;

        if (! in_array($state, ['draft', 'returned'], true)) {
            throw new BusinessValidationException(
                'PROPOSAL_NOT_EDITABLE',
                'Planning sections can only be edited on draft or returned proposals.',
                ['workflow' => ['Proposal is not in an editable state.']],
            );
        }
    }

    private function authorizeSection(User $actor, PlanningSectionType $sectionType, int $officeId): void
    {
        $this->authorization->authorize(
            user: $actor,
            permissionCode: $sectionType->managePermission(),
            recordOfficeId: $officeId,
            moduleCode: 'planning',
        );
    }
}

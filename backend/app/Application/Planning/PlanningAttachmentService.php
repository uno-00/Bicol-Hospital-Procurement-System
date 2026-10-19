<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Document\DocumentVersionService;
use App\Domain\Audit\AuditRecord;
use App\Domain\Document\DocumentVersionStatus;
use App\Models\DocumentArtifact;
use App\Models\PlanningAttachment;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Models\User;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;

/**
 * Attaches a file to a Phase 1 record through the document foundation:
 * the file is validated, scanned and versioned there, never overwritten.
 */
final class PlanningAttachmentService
{
    public function __construct(
        private readonly DocumentVersionService $documents,
        private readonly AuditEventRecorder $auditRecorder,
    ) {}

    /** Adds a version to the existing artifact, or creates the artifact first. */
    public function attach(
        ?string $existingArtifactId,
        string $ownerType,
        string $ownerId,
        string $documentType,
        string $title,
        int $officeId,
        UploadedFile $file,
        User $actor,
        ?string $requestId,
        ?string $supersedeReason = null,
    ): DocumentArtifact {
        $artifact = $existingArtifactId === null
            ? DocumentArtifact::query()->create([
                'id' => Ulid::generate()->toString(),
                'owner_type' => $ownerType,
                'owner_id' => $ownerId,
                'document_type' => $documentType,
                'classification' => 'internal',
                'title' => $title,
                'office_id' => $officeId,
                'record_version' => 1,
            ])
            : DocumentArtifact::query()->findOrFail($existingArtifactId);

        $this->documents->upload(
            artifact: $artifact,
            file: $file,
            actor: $actor,
            requestId: $requestId,
            supersedeReason: $supersedeReason,
        );

        return $artifact->load('latestVersion');
    }

    /**
     * Uploads a document onto a Phase 1 record and submits it for review.
     * Each upload is its own versioned artifact.
     */
    public function attachToRecord(
        string $ownerType,
        string $ownerId,
        string $kind,
        ?string $reviewBy,
        int $officeId,
        UploadedFile $file,
        User $actor,
        ?string $requestId,
    ): PlanningAttachment {
        $artifact = $this->attach(
            existingArtifactId: null,
            ownerType: $ownerType,
            ownerId: $ownerId,
            documentType: 'planning.'.$ownerType,
            title: $kind.' — '.$file->getClientOriginalName(),
            officeId: $officeId,
            file: $file,
            actor: $actor,
            requestId: $requestId,
        );

        $latest = $artifact->latestVersion;

        if ($latest !== null && $latest->status === DocumentVersionStatus::Draft) {
            $this->documents->submitForApproval($latest, $actor, $requestId, '"'.$latest->record_version.'"');
        }

        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: 'planning.document.attached',
            entityType: $ownerType,
            entityId: $ownerId,
            officeId: $officeId,
            newData: ['kind' => $kind, 'document_artifact_id' => $artifact->id, 'filename' => $file->getClientOriginalName()],
            requestId: $requestId,
        ));

        return PlanningAttachment::query()->create([
            'id' => Ulid::generate()->toString(),
            'owner_type' => $ownerType,
            'owner_id' => $ownerId,
            'kind' => $kind,
            'review_by' => $reviewBy,
            'document_artifact_id' => $artifact->id,
            'created_by' => $actor->id,
        ]);
    }

    /** Approves the latest version of an attachment that is waiting for review. */
    public function approve(PlanningAttachment $attachment, User $actor, ?string $requestId): PlanningAttachment
    {
        $latest = DocumentArtifact::query()->with('latestVersion')->findOrFail($attachment->document_artifact_id)->latestVersion;

        if ($latest === null) {
            throw new BusinessValidationException('DOCUMENT_MISSING', 'The document has no version to review.', ['document' => ['Upload the document first.']]);
        }

        $this->documents->approve($latest, $actor, $requestId, '"'.$latest->record_version.'"');

        return $attachment->refresh();
    }

    /** @return list<PlanningAttachment> */
    public function attachmentsOf(string $ownerType, string $ownerId): array
    {
        return PlanningAttachment::query()
            ->with('artifact.latestVersion')
            ->where('owner_type', $ownerType)
            ->where('owner_id', $ownerId)
            ->orderBy('created_at')
            ->get()
            ->all();
    }

    /** True when the record carries a usable attachment of one of these kinds. */
    public function hasUsableKind(string $ownerType, string $ownerId, string $kindPattern): bool
    {
        foreach ($this->attachmentsOf($ownerType, $ownerId) as $attachment) {
            if (preg_match($kindPattern, $attachment->kind) === 1 && $this->isUsable($attachment->document_artifact_id)) {
                return true;
            }
        }

        return false;
    }

    /** True when the artifact's latest version passed scanning and was not rejected. */
    public function isUsable(?string $artifactId): bool
    {
        if ($artifactId === null) {
            return false;
        }

        $latest = DocumentArtifact::query()->with('latestVersion')->find($artifactId)?->latestVersion;

        return $latest !== null && in_array($latest->status, [
            DocumentVersionStatus::Draft,
            DocumentVersionStatus::PendingApproval,
            DocumentVersionStatus::Approved,
        ], true);
    }

    /** @return array<string, mixed>|null */
    public function summary(?string $artifactId): ?array
    {
        if ($artifactId === null) {
            return null;
        }

        $artifact = DocumentArtifact::query()->with('latestVersion')->find($artifactId);
        $latest = $artifact?->latestVersion;

        return $artifact === null ? null : [
            'artifact_id' => $artifact->id,
            'latest_version' => $latest === null ? null : [
                'id' => $latest->id,
                'version_number' => $latest->version_number,
                'status' => $latest->status->value,
                'original_filename' => $latest->original_filename,
            ],
        ];
    }
}

<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Document\DocumentVersionService;
use App\Domain\Document\DocumentVersionStatus;
use App\Models\DocumentArtifact;
use App\Models\User;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;

/**
 * Attaches a file to a Phase 1 record through the document foundation:
 * the file is validated, scanned and versioned there, never overwritten.
 */
final class PlanningAttachmentService
{
    public function __construct(private readonly DocumentVersionService $documents) {}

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

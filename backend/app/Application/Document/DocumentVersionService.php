<?php

declare(strict_types=1);

namespace App\Application\Document;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Domain\Audit\AuditRecord;
use App\Domain\Document\DocumentScanner;
use App\Domain\Document\DocumentStorage;
use App\Domain\Document\DocumentVersionStatus;
use App\Domain\Document\ScanOutcome;
use App\Models\DocumentAccessEvent;
use App\Models\DocumentArtifact;
use App\Models\DocumentVersion;
use App\Models\User;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Exceptions\ForbiddenApiException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

final class DocumentVersionService
{
    public function __construct(
        private readonly UploadValidator $uploadValidator,
        private readonly DocumentStorage $documentStorage,
        private readonly DocumentStorage $quarantineStorage,
        private readonly DocumentScanner $scanner,
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly Clock $clock,
    ) {}

    public function upload(
        DocumentArtifact $artifact,
        UploadedFile $file,
        User $actor,
        ?string $requestId,
        ?string $supersedeReason = null,
    ): DocumentVersion {
        $this->authorization->authorize(
            user: $actor,
            permissionCode: 'document.version.upload',
            recordOfficeId: $artifact->office_id,
            moduleCode: 'document',
        );

        $this->uploadValidator->validate($file);

        $approved = $artifact->currentApprovedVersion();

        if ($approved !== null && $supersedeReason === null) {
            throw new BusinessValidationException(
                'SUPERSEDE_REASON_REQUIRED',
                'A reason is required to supersede an approved document version.',
                ['supersede_reason' => ['Reason is required when an approved version exists.']],
            );
        }

        $latest = $artifact->latestVersion;

        if ($latest !== null && in_array($latest->status, [
            DocumentVersionStatus::Draft,
            DocumentVersionStatus::PendingApproval,
            DocumentVersionStatus::PendingScan,
        ], true)) {
            throw new BusinessValidationException(
                'VERSION_IN_PROGRESS',
                'Complete or reject the current version before uploading another.',
                ['version' => ['A version is already in progress.']],
            );
        }

        $versionNumber = ($artifact->versions()->max('version_number') ?? 0) + 1;
        $versionId = Ulid::generate();
        $sanitizedName = $this->uploadValidator->sanitizeFilename($file->getClientOriginalName());
        $objectKey = $artifact->id.'/'.$versionId->toString().'/'.$sanitizedName;
        $contents = file_get_contents($file->getRealPath() ?: '') ?: '';

        return DB::transaction(function () use (
            $artifact,
            $actor,
            $requestId,
            $approved,
            $supersedeReason,
            $versionNumber,
            $versionId,
            $sanitizedName,
            $objectKey,
            $contents,
            $file,
        ): DocumentVersion {
            $this->documentStorage->put($objectKey, $contents);

            $version = DocumentVersion::query()->create([
                'id' => $versionId->toString(),
                'document_artifact_id' => $artifact->id,
                'version_number' => $versionNumber,
                'storage_disk' => $this->documentStorage->diskName(),
                'object_key' => $objectKey,
                'original_filename' => $sanitizedName,
                'mime_type' => $file->getMimeType() ?? 'application/octet-stream',
                'file_hash' => hash('sha256', $contents),
                'size_bytes' => strlen($contents),
                'status' => DocumentVersionStatus::PendingScan,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            $this->scanVersion($version);

            $artifact->record_version = (int) $artifact->record_version + 1;
            $artifact->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'document.version.uploaded',
                entityType: 'document_version',
                entityId: $version->id,
                officeId: $artifact->office_id,
                newData: [
                    'artifact_id' => $artifact->id,
                    'version_number' => $versionNumber,
                    'status' => $version->fresh()->status->value,
                    'supersedes_version_id' => $approved?->id,
                    'supersede_reason' => $supersedeReason,
                ],
                requestId: $requestId,
            ));

            if ($approved !== null && $version->fresh()->status === DocumentVersionStatus::Draft) {
                $version->supersede_reason = $supersedeReason;
                $version->save();
            }

            return $version->fresh();
        });
    }

    public function submitForApproval(DocumentVersion $version, User $actor, ?string $requestId, ?string $ifMatchHeader): DocumentVersion
    {
        $this->authorization->authorize(
            user: $actor,
            permissionCode: 'document.version.upload',
            recordOfficeId: $version->artifact->office_id,
            moduleCode: 'document',
        );

        OptimisticLock::assertMatch((int) $version->record_version, $ifMatchHeader);

        if ($version->status !== DocumentVersionStatus::Draft) {
            throw new BusinessValidationException(
                'INVALID_DOCUMENT_STATE',
                'Only draft versions can be submitted for approval.',
                ['status' => ['Version is not in draft state.']],
            );
        }

        return DB::transaction(function () use ($version, $actor, $requestId): DocumentVersion {
            $locked = DocumentVersion::query()->whereKey($version->id)->lockForUpdate()->firstOrFail();
            $locked->status = DocumentVersionStatus::PendingApproval;
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'document.version.submitted',
                entityType: 'document_version',
                entityId: $locked->id,
                officeId: $locked->artifact->office_id,
                requestId: $requestId,
            ));

            return $locked->fresh();
        });
    }

    public function approve(DocumentVersion $version, User $actor, ?string $requestId, ?string $ifMatchHeader): DocumentVersion
    {
        $this->authorization->authorize(
            user: $actor,
            permissionCode: 'document.version.approve',
            recordOfficeId: $version->artifact->office_id,
            moduleCode: 'document',
        );

        OptimisticLock::assertMatch((int) $version->record_version, $ifMatchHeader);

        if ($version->status !== DocumentVersionStatus::PendingApproval) {
            throw new BusinessValidationException(
                'INVALID_DOCUMENT_STATE',
                'Only versions pending approval can be approved.',
                ['status' => ['Version is not pending approval.']],
            );
        }

        return DB::transaction(function () use ($version, $actor, $requestId): DocumentVersion {
            $artifact = $version->artifact;
            $locked = DocumentVersion::query()->whereKey($version->id)->lockForUpdate()->firstOrFail();

            $previousApproved = DocumentVersion::query()
                ->where('document_artifact_id', $artifact->id)
                ->where('status', DocumentVersionStatus::Approved)
                ->lockForUpdate()
                ->first();

            if ($previousApproved !== null) {
                $previousApproved->status = DocumentVersionStatus::Superseded;
                $previousApproved->superseded_by_id = $locked->id;
                $previousApproved->save();
            }

            $locked->status = DocumentVersionStatus::Approved;
            $locked->approved_by = $actor->id;
            $locked->approved_at = $this->clock->now();
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'document.version.approved',
                entityType: 'document_version',
                entityId: $locked->id,
                officeId: $artifact->office_id,
                newData: [
                    'superseded_version_id' => $previousApproved?->id,
                ],
                requestId: $requestId,
            ));

            return $locked->fresh();
        });
    }

    /** @return array{contents: string, filename: string, mime_type: string} */
    public function download(DocumentVersion $version, User $actor, ?string $requestId): array
    {
        $this->authorization->authorize(
            user: $actor,
            permissionCode: 'document.version.download',
            recordOfficeId: $version->artifact->office_id,
            moduleCode: 'document',
        );

        if (! in_array($version->status, [
            DocumentVersionStatus::Draft,
            DocumentVersionStatus::PendingApproval,
            DocumentVersionStatus::Approved,
        ], true)) {
            throw new ForbiddenApiException(
                'DOCUMENT_NOT_AVAILABLE',
                'This document version is not available for download.',
            );
        }

        $storage = $version->status === DocumentVersionStatus::Quarantined
            ? $this->quarantineStorage
            : $this->resolveStorage($version);

        DocumentAccessEvent::query()->create([
            'document_version_id' => $version->id,
            'actor_type' => 'internal_user',
            'actor_id' => (string) $actor->id,
            'action' => 'download',
            'request_id' => $requestId,
            'occurred_at' => $this->clock->now(),
        ]);

        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: 'document.version.downloaded',
            entityType: 'document_version',
            entityId: $version->id,
            officeId: $version->artifact->office_id,
            requestId: $requestId,
        ));

        return [
            'contents' => $storage->get($version->object_key),
            'filename' => $version->original_filename,
            'mime_type' => $version->mime_type,
        ];
    }

    private function scanVersion(DocumentVersion $version): void
    {
        $storage = $this->resolveStorage($version);
        $absolutePath = $storage->absolutePath($version->object_key);
        $result = $this->scanner->scan($absolutePath);

        if ($result->outcome === ScanOutcome::Infected) {
            $quarantineKey = 'quarantine/'.$version->object_key;
            $this->quarantineStorage->put($quarantineKey, $storage->get($version->object_key));

            $version->storage_disk = $this->quarantineStorage->diskName();
            $version->object_key = $quarantineKey;
            $version->status = DocumentVersionStatus::Quarantined;
            $version->scan_result = ScanOutcome::Infected->value;
            $version->scan_details = $result->details;
            $version->save();

            return;
        }

        if ($result->outcome === ScanOutcome::Error) {
            $version->status = DocumentVersionStatus::Quarantined;
            $version->scan_result = ScanOutcome::Error->value;
            $version->scan_details = $result->details;
            $version->save();

            return;
        }

        $version->status = DocumentVersionStatus::Draft;
        $version->scan_result = ScanOutcome::Clean->value;
        $version->save();
    }

    private function resolveStorage(DocumentVersion $version): DocumentStorage
    {
        if ($version->storage_disk === $this->quarantineStorage->diskName()) {
            return $this->quarantineStorage;
        }

        return $this->documentStorage;
    }
}

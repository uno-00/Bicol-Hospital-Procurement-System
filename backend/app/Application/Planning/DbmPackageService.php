<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\DbmPackageStatus;
use App\Models\AppVersion;
use App\Models\IndicativePpmpItem;
use App\Models\IndicativePpmpVersion;
use App\Models\Office;
use App\Models\PlanningBp202WfpLine;
use App\Models\PlanningBp202WfpPackage;
use App\Models\PlanningDbmPackage;
use App\Models\User;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use DateTimeImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/**
 * FR-PLN-015. Assembles the DBM submission package from a locked Indicative
 * APP, the agency Indicative PPMP and the BP202 / WFP package, and
 * fingerprints each component.
 *
 * There is no DBM integration (decision register, open item 14), so the
 * system never marks the package as submitted. A user may record the
 * reference DBM gave them; the record says plainly that no integration
 * confirmed it. The official package format is still to be confirmed.
 */
final class DbmPackageService
{
    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly IndicativeAppService $apps,
        private readonly PlanningContentHasher $hasher,
        private readonly Clock $clock,
        private readonly PlanningAttachmentService $attachments,
    ) {}

    /** @param  array<string, mixed>  $details  title and purpose shown on the package */
    public function prepare(AppVersion $app, User $actor, ?string $requestId, array $details = []): PlanningDbmPackage
    {
        $agencyOfficeId = $this->agencyOfficeId();
        $this->authorization->authorize($actor, 'planning.dbm_package.prepare', $agencyOfficeId, 'planning');

        return DB::transaction(function () use ($app, $actor, $requestId, $agencyOfficeId, $details): PlanningDbmPackage {
            $locked = AppVersion::query()->with('workflowInstance')->whereKey($app->id)->lockForUpdate()->firstOrFail();

            if ($locked->workflowInstance->current_state !== 'locked' || $locked->content_hash === null) {
                throw new BusinessValidationException(
                    'APP_NOT_LOCKED',
                    'The DBM package is prepared from a locked Indicative APP.',
                    ['app' => ['Lock the Indicative APP first.']],
                );
            }

            if (AppVersion::query()->where('supersedes_app_version_id', $locked->id)->exists()) {
                throw new BusinessValidationException(
                    'APP_ALREADY_SUPERSEDED',
                    'This Indicative APP version has been superseded; prepare the package from the latest version.',
                    ['app' => ['Use the latest locked version.']],
                );
            }

            if (PlanningDbmPackage::query()->where('app_version_id', $locked->id)->exists()) {
                throw new BusinessValidationException(
                    'DBM_PACKAGE_EXISTS',
                    'A DBM package has already been prepared for this Indicative APP version.',
                    ['dbm_package' => ['Use the existing package.']],
                );
            }

            $ppmp = IndicativePpmpVersion::query()->findOrFail($locked->source_ppmp_version_id);
            $bp202 = PlanningBp202WfpPackage::query()->where('budget_call_id', $locked->budget_call_id)->orderByDesc('version_number')->first();

            if ($bp202 === null) {
                throw new BusinessValidationException(
                    'BP202_WFP_NOT_READY',
                    'Generate the consolidated BP202 and WFP before preparing the DBM package.',
                    ['bp202_wfp' => ['A BP202 / WFP package is required.']],
                );
            }

            if (! $this->appStillCurrent($locked)) {
                throw new BusinessValidationException(
                    'APP_CONTENT_CHANGED',
                    'The Indicative APP content no longer matches the hash recorded when it was locked.',
                    ['app' => ['Investigate before preparing the package.']],
                );
            }

            $manifest = [
                'format_confirmed' => false,
                'format_note' => 'The official DBM submission format has not been confirmed by BRHMC (FR-PLN-015).',
                'integration' => 'none',
                'components' => [
                    'indicative_app' => [
                        'id' => $locked->id,
                        'business_number' => $locked->business_number,
                        'version_number' => $locked->version_number,
                        'total_amount' => (string) $locked->total_amount,
                        'content_hash' => $locked->content_hash,
                    ],
                    'indicative_ppmp' => [
                        'id' => $ppmp->id,
                        'scope' => $ppmp->scope,
                        'version_number' => $ppmp->version_number,
                        'content_hash' => $this->ppmpHash($ppmp),
                    ],
                    'bp202_wfp' => [
                        'id' => $bp202->id,
                        'content_hash' => $this->bp202Hash($bp202),
                    ],
                ],
            ];

            $package = PlanningDbmPackage::query()->create([
                'id' => Ulid::generate()->toString(),
                'budget_call_id' => $locked->budget_call_id,
                'app_version_id' => $locked->id,
                'ppmp_version_id' => $ppmp->id,
                'bp202_wfp_package_id' => $bp202->id,
                'status' => DbmPackageStatus::Prepared->value,
                'manifest' => $manifest,
                'manifest_hash' => $this->hasher->hash($manifest),
                'prepared_by' => $actor->id,
                'prepared_at' => $this->clock->now(),
                'details' => $details === [] ? null : $details,
                'record_version' => 1,
            ]);

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.dbm_package.prepared',
                entityType: 'planning_dbm_package',
                entityId: $package->id,
                officeId: $agencyOfficeId,
                newData: [
                    'app_version_id' => $locked->id,
                    'manifest_hash' => $package->manifest_hash,
                ],
                requestId: $requestId,
            ));

            return $package->refresh();
        });
    }

    public function recordExternalSubmission(
        PlanningDbmPackage $package,
        string $externalReference,
        string $submittedOn,
        ?string $remarks,
        UploadedFile $evidence,
        array $submissionDetails = [],
        User $actor,
        ?string $requestId,
        ?string $ifMatchHeader,
    ): PlanningDbmPackage {
        $agencyOfficeId = $this->agencyOfficeId();
        $this->authorization->authorize($actor, 'planning.dbm_package.record_submission', $agencyOfficeId, 'planning');

        return DB::transaction(function () use ($package, $externalReference, $submittedOn, $remarks, $evidence, $submissionDetails, $actor, $requestId, $ifMatchHeader, $agencyOfficeId): PlanningDbmPackage {
            $locked = PlanningDbmPackage::query()->whereKey($package->id)->lockForUpdate()->firstOrFail();

            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatchHeader);

            if ($locked->status !== DbmPackageStatus::Prepared->value) {
                throw new BusinessValidationException(
                    'DBM_SUBMISSION_ALREADY_RECORDED',
                    'An external submission reference is already recorded for this package.',
                    ['dbm_package' => ['The recorded reference cannot be overwritten.']],
                );
            }

            $date = DateTimeImmutable::createFromFormat('!Y-m-d', $submittedOn);
            $today = $this->clock->now()->setTime(0, 0);

            if ($date === false || $date > $today) {
                throw new BusinessValidationException(
                    'DBM_SUBMISSION_DATE_INVALID',
                    'The submission date must be a valid date that is not in the future.',
                    ['submitted_on' => ['Use the date the package was actually submitted to DBM.']],
                );
            }

            $locked->external_reference = $externalReference;
            $locked->external_submitted_on = $date->format('Y-m-d');
            $artifact = $this->attachments->attach(
                existingArtifactId: null,
                ownerType: 'planning_dbm_package',
                ownerId: $locked->id,
                documentType: 'planning.dbm_submission_evidence',
                title: 'DBM submission evidence — '.$externalReference,
                officeId: $agencyOfficeId,
                file: $evidence,
                actor: $actor,
                requestId: $requestId,
            );

            if (! $this->attachments->isUsable($artifact->id)) {
                throw new BusinessValidationException(
                    'DBM_EVIDENCE_NOT_ACCEPTED',
                    'The evidence file did not pass the document checks.',
                    ['evidence' => ['Upload a clean copy of the DBM acknowledgement.']],
                );
            }

            $locked->evidence_artifact_id = $artifact->id;
            $locked->external_remarks = $remarks;
            $locked->details = [...($locked->details ?? []), ...$submissionDetails];
            $locked->external_recorded_by = $actor->id;
            $locked->external_recorded_at = $this->clock->now();
            $locked->status = DbmPackageStatus::ExternalSubmissionRecorded->value;
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.dbm_package.external_submission_recorded',
                entityType: 'planning_dbm_package',
                entityId: $locked->id,
                officeId: $agencyOfficeId,
                newData: [
                    'external_reference' => $externalReference,
                    'external_submitted_on' => $date->format('Y-m-d'),
                    'evidence_artifact_id' => $artifact->id,
                    'confirmed_by_integration' => false,
                ],
                reason: $remarks,
                requestId: $requestId,
            ));

            return $locked->refresh();
        });
    }

    /** Attaches a supporting document (transmittal letter, forms) to the package. */
    public function attachDocument(PlanningDbmPackage $package, string $kind, UploadedFile $file, User $actor, ?string $requestId): void
    {
        $agencyOfficeId = $this->agencyOfficeId();
        $this->authorization->authorize($actor, 'planning.dbm_package.prepare', $agencyOfficeId, 'planning');
        $this->attachments->attachToRecord('planning_dbm_package', $package->id, $kind, null, $agencyOfficeId, $file, $actor, $requestId);
    }

    public function find(string $packageId): PlanningDbmPackage
    {
        return PlanningDbmPackage::query()->with('appVersion')->findOrFail($packageId);
    }

    private function appStillCurrent(AppVersion $app): bool
    {
        return hash_equals((string) $app->content_hash, $this->apps->contentHash($app));
    }

    private function ppmpHash(IndicativePpmpVersion $ppmp): string
    {
        $items = IndicativePpmpItem::query()
            ->where('indicative_ppmp_version_id', $ppmp->id)
            ->orderBy('line_number')
            ->get()
            ->map(static fn (IndicativePpmpItem $item): array => [
                'id' => $item->id,
                'line_number' => $item->line_number,
                'project_proposal_id' => $item->project_proposal_id,
                'project_proposal_item_id' => $item->project_proposal_item_id,
                'description' => $item->description,
                'amount' => (string) $item->amount,
                'currency' => $item->currency,
            ])
            ->all();

        return $this->hasher->hash(['ppmp_version_id' => $ppmp->id, 'items' => $items]);
    }

    private function bp202Hash(PlanningBp202WfpPackage $package): string
    {
        $lines = PlanningBp202WfpLine::query()
            ->where('planning_bp202_wfp_package_id', $package->id)
            ->orderBy('line_type')
            ->orderBy('line_number')
            ->get()
            ->map(static fn (PlanningBp202WfpLine $line): array => [
                'id' => $line->id,
                'line_type' => $line->line_type,
                'line_number' => $line->line_number,
                'project_proposal_id' => $line->project_proposal_id,
                'fiscal_year' => $line->fiscal_year,
                'description' => $line->description,
                'amount' => (string) $line->amount,
                'currency' => $line->currency,
            ])
            ->all();

        return $this->hasher->hash(['bp202_wfp_package_id' => $package->id, 'lines' => $lines]);
    }

    private function agencyOfficeId(): int
    {
        return (int) Office::query()->where('code', 'BRHMC')->firstOrFail()->id;
    }
}

<?php

declare(strict_types=1);

namespace App\Application\Policy;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use App\Domain\Policy\PolicyVersionStatus;
use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use App\Models\LegalRule;
use App\Models\User;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class PolicyVersionService
{
    public function __construct(
        private readonly AuditEventRecorder $auditRecorder,
        private readonly Clock $clock,
    ) {}

    public function createDraftVersion(
        LegalPolicy $policy,
        string $legalSource,
        ?string $sectionReference,
        User $actor,
        ?string $requestId,
    ): LegalPolicyVersion {
        $nextVersion = (int) $policy->versions()->max('version_number') + 1;

        $version = LegalPolicyVersion::query()->create([
            'legal_policy_id' => $policy->id,
            'version_number' => $nextVersion,
            'legal_source' => $legalSource,
            'section_reference' => $sectionReference,
            'status' => PolicyVersionStatus::Draft,
        ]);

        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: 'policy.version.drafted',
            entityType: 'legal_policy_version',
            entityId: (string) $version->id,
            officeId: $actor->office_id,
            newData: [
                'policy_code' => $policy->code,
                'version_number' => $version->version_number,
                'legal_source' => $legalSource,
            ],
            requestId: $requestId,
        ));

        return $version;
    }

    /**
     * @param  mixed  $value  any JSON value (number, text, true/false, list or object)
     * @param  array<string, mixed>|null  $applicability
     */
    public function upsertRule(
        LegalPolicyVersion $version,
        string $parameter,
        mixed $value,
        ?array $applicability,
        User $actor,
        ?string $requestId,
    ): LegalRule {
        if ($version->status !== PolicyVersionStatus::Draft) {
            throw new BusinessValidationException(
                'POLICY_NOT_DRAFT',
                'Rules can only be changed on draft policy versions.',
                ['status' => ['Only draft versions are editable.']],
            );
        }

        $rule = LegalRule::query()->updateOrCreate(
            [
                'legal_policy_version_id' => $version->id,
                'parameter' => $parameter,
            ],
            [
                'value' => $value,
                'applicability' => $applicability,
            ],
        );

        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: 'policy.rule.upserted',
            entityType: 'legal_rule',
            entityId: (string) $rule->id,
            officeId: $actor->office_id,
            newData: [
                'policy_version_id' => $version->id,
                'parameter' => $parameter,
                'value' => $value,
            ],
            requestId: $requestId,
        ));

        return $rule;
    }

    public function activate(
        LegalPolicyVersion $version,
        CarbonImmutable $effectiveFrom,
        User $actor,
        ?string $requestId,
        ?string $ifMatchHeader,
    ): LegalPolicyVersion {
        if ($version->status !== PolicyVersionStatus::Draft) {
            throw new BusinessValidationException(
                'POLICY_NOT_DRAFT',
                'Only draft policy versions can be activated.',
                ['status' => ['This version is not a draft.']],
            );
        }

        OptimisticLock::assertMatch((int) $version->record_version, $ifMatchHeader);

        return DB::transaction(function () use ($version, $effectiveFrom, $actor, $requestId): LegalPolicyVersion {
            $locked = LegalPolicyVersion::query()->whereKey($version->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== PolicyVersionStatus::Draft) {
                throw new BusinessValidationException(
                    'POLICY_NOT_DRAFT',
                    'Only draft policy versions can be activated.',
                    ['status' => ['This version is not a draft.']],
                );
            }

            $previousActive = LegalPolicyVersion::query()
                ->where('legal_policy_id', $locked->legal_policy_id)
                ->where('status', PolicyVersionStatus::Active)
                ->lockForUpdate()
                ->orderByDesc('version_number')
                ->first();

            if ($previousActive !== null) {
                $previousActive->status = PolicyVersionStatus::Superseded;
                $previousActive->effective_to = $effectiveFrom->subDay()->toDateString();
                $previousActive->save();
            }

            $locked->status = PolicyVersionStatus::Active;
            $locked->effective_from = $effectiveFrom->toDateString();
            $locked->effective_to = null;
            $locked->activated_by = $actor->id;
            $locked->activated_at = $this->clock->now();
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'policy.version.activated',
                entityType: 'legal_policy_version',
                entityId: (string) $locked->id,
                officeId: $actor->office_id,
                newData: [
                    'policy_id' => $locked->legal_policy_id,
                    'version_number' => $locked->version_number,
                    'effective_from' => $locked->effective_from?->format('Y-m-d'),
                    'superseded_version_id' => $previousActive?->id,
                ],
                requestId: $requestId,
            ));

            return $locked->refresh();
        });
    }
}

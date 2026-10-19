<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Workflow\WorkflowTransitionSideEffect;
use App\Domain\Audit\AuditRecord;
use App\Domain\Workflow\TransitionCommand;
use App\Domain\Workflow\TransitionDefinition;
use App\Models\AppVersion;
use App\Models\User;
use App\Models\WorkflowInstance;
use App\Models\WorkflowTransitionHistory;

/**
 * When an Indicative APP reaches `locked`, record who locked it, when, and
 * a SHA-256 hash of its exact content. Runs inside the transition's
 * database transaction.
 */
final class IndicativeAppTransitionSideEffect implements WorkflowTransitionSideEffect
{
    public function __construct(
        private readonly IndicativeAppService $apps,
        private readonly AuditEventRecorder $auditRecorder,
    ) {}

    public function supports(WorkflowInstance $instance, TransitionDefinition $transition): bool
    {
        return $instance->entity_type === IndicativeAppService::ENTITY_TYPE
            && $transition->to === 'locked';
    }

    public function afterTransition(
        WorkflowInstance $instance,
        TransitionDefinition $transition,
        TransitionCommand $command,
        WorkflowTransitionHistory $history,
        User $actor,
        ?string $requestId,
    ): void {
        $version = AppVersion::query()->whereKey($instance->entity_id)->lockForUpdate()->firstOrFail();

        $version->content_hash = $this->apps->contentHash($version);
        $version->locked_by = $actor->id;
        $version->locked_at = $history->occurred_at;
        $version->record_version = (int) $version->record_version + 1;
        $version->save();

        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: 'planning.app.locked',
            entityType: IndicativeAppService::ENTITY_TYPE,
            entityId: $version->id,
            officeId: $instance->office_id,
            newData: [
                'business_number' => $version->business_number,
                'version_number' => $version->version_number,
                'content_hash' => $version->content_hash,
                'workflow_transition_id' => $history->id,
            ],
            reason: $command->reason,
            requestId: $requestId,
        ));
    }
}

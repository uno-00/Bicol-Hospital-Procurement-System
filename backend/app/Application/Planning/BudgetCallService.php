<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\BudgetCallStatus;
use App\Models\BudgetCall;
use App\Models\User;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

final class BudgetCallService
{
    public function __construct(
        private readonly AuditEventRecorder $auditRecorder,
        private readonly Clock $clock,
        private readonly PlanningAttachmentService $attachments,
    ) {}

    /** Attaches, or replaces with a new version, the Budget Call memorandum. Draft calls only. */
    public function attachMemorandum(
        BudgetCall $budgetCall,
        UploadedFile $file,
        User $actor,
        ?string $requestId,
        ?string $ifMatchHeader,
        ?string $supersedeReason = null,
    ): BudgetCall {
        return DB::transaction(function () use ($budgetCall, $file, $actor, $requestId, $ifMatchHeader, $supersedeReason): BudgetCall {
            $locked = BudgetCall::query()->whereKey($budgetCall->id)->lockForUpdate()->firstOrFail();

            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatchHeader);

            if ($locked->status !== BudgetCallStatus::Draft->value) {
                throw new BusinessValidationException(
                    'BUDGET_CALL_NOT_DRAFT',
                    'The memorandum can only be attached while the Budget Call is a draft.',
                    ['status' => ['Budget Call must be in draft status.']],
                );
            }

            $artifact = $this->attachments->attach(
                existingArtifactId: $locked->memorandum_artifact_id,
                ownerType: 'budget_call',
                ownerId: $locked->id,
                documentType: 'planning.budget_call_memorandum',
                title: 'Budget Call memorandum — FY '.$locked->fiscal_year,
                officeId: (int) $actor->office_id,
                file: $file,
                actor: $actor,
                requestId: $requestId,
                supersedeReason: $supersedeReason,
            );

            $locked->memorandum_artifact_id = $artifact->id;
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.budget_call.memorandum_attached',
                entityType: 'budget_call',
                entityId: $locked->id,
                officeId: $actor->office_id,
                newData: ['document_artifact_id' => $artifact->id],
                requestId: $requestId,
            ));

            return $locked->refresh();
        });
    }

    public function create(
        int $fiscalYear,
        string $title,
        ?string $instructions,
        User $actor,
        ?string $requestId,
    ): BudgetCall {
        $budgetCall = BudgetCall::query()->create([
            'id' => Ulid::generate()->toString(),
            'fiscal_year' => $fiscalYear,
            'title' => $title,
            'instructions' => $instructions,
            'status' => BudgetCallStatus::Draft->value,
            'record_version' => 1,
        ]);

        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: 'planning.budget_call.created',
            entityType: 'budget_call',
            entityId: $budgetCall->id,
            officeId: $actor->office_id,
            newData: [
                'fiscal_year' => $fiscalYear,
                'title' => $title,
                'status' => BudgetCallStatus::Draft->value,
            ],
            requestId: $requestId,
        ));

        return $budgetCall;
    }

    public function open(BudgetCall $budgetCall, User $actor, ?string $requestId, ?string $ifMatchHeader): BudgetCall
    {
        return DB::transaction(function () use ($budgetCall, $actor, $requestId, $ifMatchHeader): BudgetCall {
            $locked = BudgetCall::query()->whereKey($budgetCall->id)->lockForUpdate()->firstOrFail();

            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatchHeader);

            if ($locked->status !== BudgetCallStatus::Draft->value) {
                throw new BusinessValidationException(
                    'BUDGET_CALL_NOT_DRAFT',
                    'Only draft Budget Calls can be opened.',
                    ['status' => ['Budget Call must be in draft status.']],
                );
            }

            if (! $this->attachments->isUsable($locked->memorandum_artifact_id)) {
                throw new BusinessValidationException(
                    'BUDGET_CALL_MEMORANDUM_REQUIRED',
                    'Attach the Budget Call memorandum or policy before opening the Budget Call.',
                    ['memorandum' => ['A memorandum or policy document is required (BRHMC answer C4).']],
                );
            }

            $existingOpen = BudgetCall::query()
                ->where('status', BudgetCallStatus::Open->value)
                ->whereKeyNot($locked->id)
                ->exists();

            if ($existingOpen) {
                throw new BusinessValidationException(
                    'BUDGET_CALL_ALREADY_OPEN',
                    'Only one Budget Call may be open at a time.',
                    ['status' => ['Close the current open Budget Call before opening another.']],
                );
            }

            $now = $this->clock->now();
            $previousStatus = $locked->status;

            $locked->status = BudgetCallStatus::Open->value;
            $locked->opens_at = $now;
            $locked->opened_by = $actor->id;
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.budget_call.opened',
                entityType: 'budget_call',
                entityId: $locked->id,
                officeId: $actor->office_id,
                oldData: ['status' => $previousStatus],
                newData: ['status' => BudgetCallStatus::Open->value, 'opens_at' => $now->format(\DateTimeInterface::ATOM)],
                requestId: $requestId,
            ));

            return $locked->refresh();
        });
    }

    public function close(BudgetCall $budgetCall, User $actor, ?string $requestId, ?string $ifMatchHeader): BudgetCall
    {
        return DB::transaction(function () use ($budgetCall, $actor, $requestId, $ifMatchHeader): BudgetCall {
            $locked = BudgetCall::query()->whereKey($budgetCall->id)->lockForUpdate()->firstOrFail();

            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatchHeader);

            if ($locked->status !== BudgetCallStatus::Open->value) {
                throw new BusinessValidationException(
                    'BUDGET_CALL_NOT_OPEN',
                    'Only open Budget Calls can be closed.',
                    ['status' => ['Budget Call must be open.']],
                );
            }

            $now = $this->clock->now();
            $previousStatus = $locked->status;

            $locked->status = BudgetCallStatus::Closed->value;
            $locked->closes_at = $now;
            $locked->closed_by = $actor->id;
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.budget_call.closed',
                entityType: 'budget_call',
                entityId: $locked->id,
                officeId: $actor->office_id,
                oldData: ['status' => $previousStatus],
                newData: ['status' => BudgetCallStatus::Closed->value, 'closes_at' => $now->format(\DateTimeInterface::ATOM)],
                requestId: $requestId,
            ));

            return $locked->refresh();
        });
    }

    public function find(string $budgetCallId): BudgetCall
    {
        return BudgetCall::query()->findOrFail($budgetCallId);
    }
}

<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Identity\OfficeScopeChecker;
use App\Application\Identity\PermissionResolver;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\IndicativePpmpStatus;
use App\Domain\Planning\PlanLineBuilder;
use App\Domain\Planning\PpmpScope;
use App\Models\BudgetCall;
use App\Models\IndicativePpmpItem;
use App\Models\IndicativePpmpVersion;
use App\Models\Office;
use App\Models\ProjectProposal;
use App\Models\ProjectRanking;
use App\Models\User;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * FR-PLN-009. Indicative PPMPs at three levels:
 * - office: one office's own approved projects (prepared by the proponent);
 * - division: every approved project of the offices under a division
 *   (consolidated by the Division Head, BRHMC answer B3);
 * - agency: the latest consolidated division PPMPs (BAC Secretariat, B3).
 *
 * Lines are built on the server by PlanLineBuilder. A draft can be
 * rebuilt; a consolidated version is read-only and changes only through a
 * revision, which is a new version.
 */
final class IndicativePpmpService
{
    public function __construct(
        private readonly AuditEventRecorder $auditRecorder,
        private readonly AuthorizationPipeline $authorization,
        private readonly PermissionResolver $permissions,
        private readonly OfficeScopeChecker $scopeChecker,
        private readonly ProposalPlanData $planData,
        private readonly Clock $clock,
    ) {}

    public function createVersion(
        string $budgetCallId,
        PpmpScope $scope,
        User $actor,
        ?string $requestId,
        ?int $officeId = null,
    ): IndicativePpmpVersion {
        BudgetCall::query()->findOrFail($budgetCallId);

        if ($scope === PpmpScope::Agency) {
            $officeId = $this->planData->rootId();
        } elseif ($officeId === null) {
            throw new BusinessValidationException(
                'OFFICE_REQUIRED',
                'An office is required for an office or division Indicative PPMP.',
                ['office_id' => ['Office is required.']],
            );
        } else {
            Office::query()->findOrFail($officeId);
        }

        if ($scope === PpmpScope::Division && ! $this->planData->isDivision($officeId)) {
            throw new BusinessValidationException(
                'PPMP_NOT_A_DIVISION',
                'A division Indicative PPMP is prepared for a division directly under the agency.',
                ['office_id' => ['Choose a division.']],
            );
        }

        $this->authorizePrepare($actor, $scope, (int) $officeId);

        return DB::transaction(function () use ($budgetCallId, $scope, $actor, $requestId, $officeId): IndicativePpmpVersion {
            BudgetCall::query()->lockForUpdate()->findOrFail($budgetCallId);

            $existing = IndicativePpmpVersion::query()
                ->where('budget_call_id', $budgetCallId)
                ->where('office_id', $officeId)
                ->where('scope', $scope->value)
                ->exists();

            if ($existing) {
                throw new BusinessValidationException(
                    'PPMP_VERSION_EXISTS',
                    'An Indicative PPMP already exists for this Budget Call and scope.',
                    ['ppmp' => ['Use the existing PPMP, or revise it once it is consolidated.']],
                );
            }

            $version = IndicativePpmpVersion::query()->create([
                'id' => Ulid::generate()->toString(),
                'budget_call_id' => $budgetCallId,
                'office_id' => $officeId,
                'scope' => $scope->value,
                'version_number' => 1,
                'status' => IndicativePpmpStatus::Draft->value,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            $lineCount = $this->rebuildLines($version);

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.ppmp.version.created',
                entityType: 'indicative_ppmp_version',
                entityId: $version->id,
                officeId: $officeId,
                newData: ['budget_call_id' => $budgetCallId, 'scope' => $scope->value, 'line_count' => $lineCount],
                requestId: $requestId,
            ));

            return $this->find($version->id);
        });
    }

    public function consolidate(
        IndicativePpmpVersion $version,
        User $actor,
        ?string $requestId,
        ?string $ifMatchHeader,
    ): IndicativePpmpVersion {
        $this->authorizePrepare($actor, PpmpScope::from($version->scope), (int) $version->office_id);

        return DB::transaction(function () use ($version, $actor, $requestId, $ifMatchHeader): IndicativePpmpVersion {
            $locked = IndicativePpmpVersion::query()->whereKey($version->id)->lockForUpdate()->firstOrFail();

            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatchHeader);
            $this->assertNotSuperseded($locked);
            $this->assertNotUsedDownstream($locked);

            if ($locked->status !== IndicativePpmpStatus::Draft->value) {
                throw new BusinessValidationException(
                    'PPMP_ALREADY_CONSOLIDATED',
                    'This Indicative PPMP is already consolidated. Changes need a controlled revision.',
                    ['ppmp' => ['Revise the PPMP to change it.']],
                );
            }

            $lineCount = $this->rebuildLines($locked);

            if ($lineCount === 0) {
                throw new BusinessValidationException(
                    'PPMP_NO_ELIGIBLE_PROPOSALS',
                    $locked->scope === PpmpScope::Agency->value
                        ? 'No consolidated division PPMP is available to consolidate.'
                        : 'No approved proposals are available to consolidate.',
                    ['proposals' => ['Approve project proposals, and consolidate division PPMPs for the agency PPMP.']],
                );
            }

            $locked->status = IndicativePpmpStatus::Consolidated->value;
            $locked->consolidated_at = $this->clock->now();
            $locked->consolidated_by = $actor->id;
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.ppmp.consolidated',
                entityType: 'indicative_ppmp_version',
                entityId: $locked->id,
                officeId: $locked->office_id,
                newData: ['line_count' => $lineCount, 'budget_call_id' => $locked->budget_call_id, 'scope' => $locked->scope],
                requestId: $requestId,
            ));

            return $this->find($locked->id);
        });
    }

    /** Rebuilds the lines of a draft from the current approved proposals or division PPMPs. */
    public function refreshDraft(IndicativePpmpVersion $version, User $actor, ?string $requestId, ?string $ifMatchHeader): IndicativePpmpVersion
    {
        $this->authorizePrepare($actor, PpmpScope::from($version->scope), (int) $version->office_id);

        return DB::transaction(function () use ($version, $actor, $requestId, $ifMatchHeader): IndicativePpmpVersion {
            $locked = IndicativePpmpVersion::query()->whereKey($version->id)->lockForUpdate()->firstOrFail();

            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatchHeader);

            if ($locked->status !== IndicativePpmpStatus::Draft->value) {
                throw new BusinessValidationException(
                    'PPMP_ALREADY_CONSOLIDATED',
                    'Only a draft Indicative PPMP can be refreshed.',
                    ['ppmp' => ['Revise the PPMP to change it.']],
                );
            }

            $lineCount = $this->rebuildLines($locked);
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.ppmp.refreshed',
                entityType: 'indicative_ppmp_version',
                entityId: $locked->id,
                officeId: $locked->office_id,
                newData: ['line_count' => $lineCount],
                requestId: $requestId,
            ));

            return $this->find($locked->id);
        });
    }

    /**
     * Controlled revision of a consolidated PPMP: a new draft version that
     * supersedes it, with a reason. The old version stays unchanged.
     */
    public function revise(IndicativePpmpVersion $source, string $reason, User $actor, ?string $requestId): IndicativePpmpVersion
    {
        $this->authorization->authorize($actor, 'planning.ppmp.revise', (int) $source->office_id, 'planning');

        $reason = trim($reason);

        if ($reason === '') {
            throw new BusinessValidationException(
                'PPMP_REVISION_REASON_REQUIRED',
                'A reason is required to revise an Indicative PPMP.',
                ['reason' => ['Give the reason for the revision.']],
            );
        }

        return DB::transaction(function () use ($source, $reason, $actor, $requestId): IndicativePpmpVersion {
            BudgetCall::query()->lockForUpdate()->findOrFail($source->budget_call_id);
            $locked = IndicativePpmpVersion::query()->whereKey($source->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== IndicativePpmpStatus::Consolidated->value) {
                throw new BusinessValidationException(
                    'PPMP_NOT_REVISABLE',
                    'Only a consolidated Indicative PPMP can be revised.',
                    ['ppmp' => ['Consolidate this version first.']],
                );
            }

            $this->assertNotSuperseded($locked);
            $this->assertNotUsedDownstream($locked);

            $revision = IndicativePpmpVersion::query()->create([
                'id' => Ulid::generate()->toString(),
                'budget_call_id' => $locked->budget_call_id,
                'office_id' => $locked->office_id,
                'scope' => $locked->scope,
                'version_number' => (int) $locked->version_number + 1,
                'status' => IndicativePpmpStatus::Draft->value,
                'supersedes_ppmp_version_id' => $locked->id,
                'revision_reason' => $reason,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            $this->rebuildLines($revision);

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.ppmp.revision_created',
                entityType: 'indicative_ppmp_version',
                entityId: $revision->id,
                officeId: $locked->office_id,
                oldData: ['ppmp_version_id' => $locked->id, 'version_number' => $locked->version_number],
                newData: ['version_number' => $revision->version_number, 'scope' => $revision->scope],
                reason: $reason,
                requestId: $requestId,
            ));

            return $this->find($revision->id);
        });
    }

    public function find(string $ppmpId): IndicativePpmpVersion
    {
        return IndicativePpmpVersion::query()
            ->with(['items.projectProposal', 'items.projectProposalItem', 'office', 'budgetCall', 'supersededBy'])
            ->findOrFail($ppmpId);
    }

    /** Loads a PPMP version only if it is inside the actor's office scope. */
    public function findVisible(string $ppmpId, User $actor): IndicativePpmpVersion
    {
        $version = $this->find($ppmpId);
        $this->authorization->authorize($actor, 'planning.ppmp.view', (int) $version->office_id, 'planning');

        return $version;
    }

    /** @return Collection<int, IndicativePpmpVersion> versions inside the actor's office scope */
    public function listForBudgetCall(string $budgetCallId, User $actor, ?PpmpScope $scope = null): Collection
    {
        $query = IndicativePpmpVersion::query()
            ->with(['office', 'supersededBy'])
            ->where('budget_call_id', $budgetCallId)
            ->orderBy('scope')
            ->orderBy('office_id')
            ->orderBy('version_number');

        if ($scope !== null) {
            $query->where('scope', $scope->value);
        }

        return $query->get()
            ->filter(fn (IndicativePpmpVersion $version): bool => $this->scopeChecker->allows($actor, (int) $version->office_id))
            ->values();
    }

    /** The newest version of the agency-wide PPMP for a Budget Call, whatever its status. */
    public static function currentAgencyVersion(string $budgetCallId): ?IndicativePpmpVersion
    {
        return IndicativePpmpVersion::query()
            ->where('budget_call_id', $budgetCallId)
            ->where('scope', PpmpScope::Agency->value)
            ->orderByDesc('version_number')
            ->first();
    }

    /** Replaces the lines of a draft version with lines built from the current sources. */
    private function rebuildLines(IndicativePpmpVersion $version): int
    {
        IndicativePpmpItem::query()->where('indicative_ppmp_version_id', $version->id)->delete();

        $lines = $version->scope === PpmpScope::Agency->value
            ? $this->agencyLines($version->budget_call_id)
            : PlanLineBuilder::ppmpLines($this->eligibleProposals($version));

        foreach ($lines as $line) {
            IndicativePpmpItem::query()->create([
                'id' => Ulid::generate()->toString(),
                'indicative_ppmp_version_id' => $version->id,
                'project_proposal_id' => $line['project_proposal_id'],
                'project_proposal_item_id' => null,
                'line_number' => $line['line_number'],
                'description' => mb_substr((string) $line['description'], 0, 255),
                'amount' => $line['amount'],
                'currency' => 'PHP',
                'office_id' => $line['office_id'],
                'category' => $line['category'],
                'expense_class' => $line['expense_class'],
                'quantity' => $line['quantity'],
                'unit' => $line['unit'],
                'schedule' => $line['schedule'],
                'requires_myca' => $line['requires_myca'],
                'fund_source' => $line['fund_source'],
            ]);
        }

        return count($lines);
    }

    /** @return list<array<string, mixed>> */
    private function eligibleProposals(IndicativePpmpVersion $version): array
    {
        $proposals = ProjectProposal::query()
            ->with(['items', 'yearAmounts', 'planningSections', 'budgetCall'])
            ->where('budget_call_id', $version->budget_call_id)
            ->whereHas('workflowInstance', fn ($builder) => $builder->where('current_state', 'approved'))
            ->get()
            ->filter(fn (ProjectProposal $proposal): bool => $version->scope === PpmpScope::Office->value
                ? (int) $proposal->office_id === (int) $version->office_id
                : $this->planData->divisionOf((int) $proposal->office_id) === (int) $version->office_id);

        return $proposals
            ->map(fn (ProjectProposal $proposal): array => $this->planData->of($proposal))
            ->filter(static fn (array $data): bool => bccomp(PlanLineBuilder::fyAmount($data), '0', 2) > 0)
            ->values()
            ->all();
    }

    /** @return list<array<string, mixed>> lines of the latest consolidated PPMP of every division */
    private function agencyLines(string $budgetCallId): array
    {
        $latestPerDivision = IndicativePpmpVersion::query()
            ->with('items')
            ->where('budget_call_id', $budgetCallId)
            ->where('scope', PpmpScope::Division->value)
            ->where('status', IndicativePpmpStatus::Consolidated->value)
            ->orderBy('office_id')
            ->orderByDesc('version_number')
            ->get()
            ->unique('office_id')
            ->filter(fn (IndicativePpmpVersion $version): bool => ! IndicativePpmpVersion::query()
                ->where('supersedes_ppmp_version_id', $version->id)
                ->where('status', IndicativePpmpStatus::Consolidated->value)
                ->exists());

        $lines = [];

        foreach ($latestPerDivision as $division) {
            foreach ($division->items as $item) {
                $lines[] = [
                    'line_number' => count($lines) + 1,
                    'project_proposal_id' => $item->project_proposal_id,
                    'description' => $item->description,
                    'office_id' => $item->office_id,
                    'category' => $item->category,
                    'expense_class' => $item->expense_class,
                    'quantity' => $item->quantity,
                    'unit' => $item->unit,
                    'amount' => (string) $item->amount,
                    'schedule' => $item->schedule,
                    'requires_myca' => (bool) $item->requires_myca,
                    'fund_source' => $item->fund_source,
                ];
            }
        }

        return $lines;
    }

    /**
     * An office PPMP may be prepared by its proponent (planning.ppmp.prepare_own)
     * or by someone with consolidation authority. Division and agency PPMPs
     * need planning.ppmp.consolidate. All are limited by office scope.
     */
    private function authorizePrepare(User $actor, PpmpScope $scope, int $officeId): void
    {
        if ($scope === PpmpScope::Office && ! $this->permissions->hasPermission($actor, 'planning.ppmp.consolidate')) {
            $this->authorization->authorize($actor, 'planning.ppmp.prepare_own', $officeId, 'planning');

            return;
        }

        $this->authorization->authorize($actor, 'planning.ppmp.consolidate', $officeId, 'planning');
    }

    private function assertNotSuperseded(IndicativePpmpVersion $version): void
    {
        if (IndicativePpmpVersion::query()->where('supersedes_ppmp_version_id', $version->id)->exists()) {
            throw new BusinessValidationException(
                'PPMP_SUPERSEDED',
                'This Indicative PPMP version has been superseded by a revision.',
                ['ppmp' => ['Work on the latest version instead.']],
            );
        }
    }

    /** Once a ranking round is built from the agency PPMP, that PPMP is fixed. */
    private function assertNotUsedDownstream(IndicativePpmpVersion $version): void
    {
        if ($version->scope !== PpmpScope::Agency->value) {
            return;
        }

        if (ProjectRanking::query()->where('budget_call_id', $version->budget_call_id)->exists()) {
            throw new BusinessValidationException(
                'PPMP_LOCKED_BY_RANKING',
                'Projects were already ranked from the agency Indicative PPMP, so it can no longer change.',
                ['ppmp' => ['The agency PPMP is fixed once the ranking round starts.']],
            );
        }
    }
}

<?php

declare(strict_types=1);

namespace App\Application\Budget;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningAttachmentService;
use App\Application\Planning\ProposalPlanData;
use App\Domain\Audit\AuditRecord;
use App\Models\AppVersion;
use App\Models\FinalPpmp;
use App\Models\FinalPpmpItem;
use App\Models\Fund;
use App\Models\IndicativePpmpItem;
use App\Models\Office;
use App\Models\User;
use App\Models\WorkflowDefinition;
use App\Models\WorkflowInstance;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/**
 * FR-BUD-005. A division's Final PPMP and WFP, prepared within the amount
 * actually allocated. It starts from the division's HoPE-selected projects
 * in the locked Indicative APP (approved planning information) and keeps
 * the link to each project. The division sets the fund, quarter, quantity
 * and unit cost of each line, or removes a line with a reason. An approved
 * version is changed only by a new version (revision).
 */
final class FinalPpmpService
{
    public const WORKFLOW = 'budget.final_ppmp';

    private const EDITABLE = ['draft', 'returned'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly BudgetBalances $balances,
        private readonly ProposalPlanData $offices,
        private readonly PlanningAttachmentService $attachments,
    ) {}

    /** The division's current approved Final PPMP: the newest approved version. */
    public static function currentApproved(int $fiscalYear, int $divisionId): ?FinalPpmp
    {
        return FinalPpmp::query()
            ->with('items')
            ->where('fiscal_year', $fiscalYear)
            ->where('office_id', $divisionId)
            ->whereHas('workflowInstance', static fn ($query) => $query->where('current_state', 'approved'))
            ->orderByDesc('version_number')
            ->first();
    }

    public function generate(int $fiscalYear, int $divisionId, User $actor, ?string $requestId): FinalPpmp
    {
        $this->authorization->authorize($actor, 'budget.final_ppmp.manage', $divisionId, 'budget');

        if (! $this->offices->isDivision($divisionId)) {
            throw new BusinessValidationException('FINAL_PPMP_NOT_A_DIVISION', 'A Final PPMP is prepared for a division.', ['office' => ['Choose a division.']]);
        }

        return DB::transaction(function () use ($fiscalYear, $divisionId, $actor, $requestId): FinalPpmp {
            $division = Office::query()->lockForUpdate()->findOrFail($divisionId);

            if (bccomp($this->balances->allocatedToDivision($fiscalYear, $divisionId), '0', 2) <= 0) {
                throw new BusinessValidationException('FINAL_PPMP_NO_ALLOCATION', 'The division has no confirmed allocation for FY '.$fiscalYear.' yet.', ['allocation' => ['Confirm the division allocation first.']]);
            }

            $this->assertNothingInProgress($fiscalYear, $divisionId);

            if (self::currentApproved($fiscalYear, $divisionId) !== null) {
                throw new BusinessValidationException('FINAL_PPMP_EXISTS', 'The division already has an approved Final PPMP. Changes are made through a revision.', ['final_ppmp' => ['Revise the approved version.']]);
            }

            $app = AppVersion::query()
                ->where('fiscal_year', $fiscalYear)
                ->where('app_type', 'indicative')
                ->whereHas('workflowInstance', static fn ($query) => $query->where('current_state', 'locked'))
                ->whereDoesntHave('supersededBy')
                ->orderByDesc('version_number')
                ->with('items')
                ->first();

            if ($app === null) {
                throw new BusinessValidationException('FINAL_PPMP_NO_INDICATIVE_APP', 'The FY '.$fiscalYear.' Indicative APP is not locked yet, so there is no approved planning to start from.', ['app' => ['Lock the Indicative APP first.']]);
            }

            $ppmp = $this->newVersion($fiscalYear, $division, 1, null, null, $actor, $app->id);
            $lineNumber = 0;

            foreach ($app->items as $appItem) {
                if ($this->offices->divisionOf((int) $appItem->office_id) !== $divisionId) {
                    continue;
                }

                $sources = IndicativePpmpItem::query()
                    ->where('indicative_ppmp_version_id', $app->source_ppmp_version_id)
                    ->where('project_proposal_id', $appItem->project_proposal_id)
                    ->orderBy('line_number')
                    ->get();

                foreach ($sources as $source) {
                    $quantity = bccomp((string) ($source->quantity ?? '0'), '0', 2) > 0 ? (string) $source->quantity : '1';
                    $class = $source->expense_class ?? 'MOOE';

                    FinalPpmpItem::query()->create([
                        'id' => Ulid::generate()->toString(),
                        'final_ppmp_id' => $ppmp->id,
                        'line_number' => ++$lineNumber,
                        'office_id' => $source->office_id ?? $appItem->office_id,
                        'description' => $source->description,
                        'category' => (string) $source->category,
                        'unit' => $source->unit ?? 'lot',
                        'quantity' => $quantity,
                        'unit_cost' => bcdiv((string) $source->amount, $quantity, 2),
                        'amount' => (string) $source->amount,
                        'expense_class' => $class,
                        'fund_id' => $this->fundFor($fiscalYear, $divisionId, $class),
                        'quarter' => $source->schedule ?? 'Q1',
                        'mode_label' => null,
                        'project_proposal_id' => $appItem->project_proposal_id,
                        'app_item_id' => $appItem->id,
                    ]);
                }
            }

            if ($lineNumber === 0) {
                throw new BusinessValidationException('FINAL_PPMP_NO_PROJECTS', 'No HoPE-selected project of this division is in the locked Indicative APP.', ['app' => ['There is nothing to plan for this division.']]);
            }

            $this->audit($actor, 'budget.final_ppmp.prepared', $ppmp, null, ['line_count' => $lineNumber, 'source_app_version_id' => $app->id], null, $requestId);

            return $this->find($ppmp->id);
        });
    }

    /** New draft version from the current approved one, with a note. */
    public function revise(FinalPpmp $source, string $note, User $actor, ?string $requestId): FinalPpmp
    {
        $this->authorization->authorize($actor, 'budget.final_ppmp.manage', (int) $source->office_id, 'budget');

        if (trim($note) === '') {
            throw new BusinessValidationException('FINAL_PPMP_REVISION_REASON_REQUIRED', 'A reason is required to revise an approved Final PPMP.', ['note' => ['Give the reason for the revision.']]);
        }

        return DB::transaction(function () use ($source, $note, $actor, $requestId): FinalPpmp {
            $division = Office::query()->lockForUpdate()->findOrFail($source->office_id);
            $current = self::currentApproved((int) $source->fiscal_year, (int) $source->office_id);

            if ($current === null || $current->id !== $source->id) {
                throw new BusinessValidationException('FINAL_PPMP_NOT_REVISABLE', 'Only the division\'s current approved Final PPMP can be revised.', ['final_ppmp' => ['Revise the current approved version.']]);
            }

            $this->assertNothingInProgress((int) $source->fiscal_year, (int) $source->office_id);

            $ppmp = $this->newVersion((int) $source->fiscal_year, $division, (int) $source->version_number + 1, $source->id, trim($note), $actor, $source->source_app_version_id);

            foreach ($current->items as $item) {
                FinalPpmpItem::query()->create([...$item->only($item->getFillable()), 'id' => Ulid::generate()->toString(), 'final_ppmp_id' => $ppmp->id]);
            }

            $this->audit($actor, 'budget.final_ppmp.revision_created', $ppmp, ['final_ppmp_id' => $source->id], ['version_number' => $ppmp->version_number], trim($note), $requestId);

            return $this->find($ppmp->id);
        });
    }

    /**
     * Changes the fund, quarter, quantity or unit cost of a line.
     *
     * @param  array{fund_id?: ?string, quarter?: string, quantity?: string|float, unit_cost?: string|float, description?: string}  $changes
     */
    public function updateItem(FinalPpmp $ppmp, string $itemId, array $changes, User $actor, ?string $requestId, ?string $ifMatch): FinalPpmp
    {
        return $this->editing($ppmp, $actor, $ifMatch, function (FinalPpmp $locked) use ($itemId, $changes, $actor, $requestId): void {
            $item = FinalPpmpItem::query()->where('final_ppmp_id', $locked->id)->findOrFail($itemId);
            $old = $item->only(['fund_id', 'quarter', 'quantity', 'unit_cost', 'amount', 'description']);

            if (array_key_exists('fund_id', $changes) && $changes['fund_id'] !== null && ! Fund::query()->whereKey($changes['fund_id'])->where('fiscal_year', $locked->fiscal_year)->exists()) {
                throw new BusinessValidationException('FINAL_PPMP_FUND_UNKNOWN', 'Choose a fund of FY '.$locked->fiscal_year.'.', ['fund_id' => ['Unknown fund.']]);
            }

            $item->fill(array_intersect_key($changes, array_flip(['fund_id', 'quarter', 'quantity', 'unit_cost', 'description'])));
            $item->amount = bcmul((string) $item->unit_cost, (string) $item->quantity, 2);
            $item->save();

            $this->audit($actor, 'budget.final_ppmp.item_changed', $locked, $old, $item->only(['fund_id', 'quarter', 'quantity', 'unit_cost', 'amount', 'description']), null, $requestId);
        });
    }

    public function removeItem(FinalPpmp $ppmp, string $itemId, string $reason, User $actor, ?string $requestId, ?string $ifMatch): FinalPpmp
    {
        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A reason is required to remove a line.', ['reason' => ['Give the reason.']]);
        }

        return $this->editing($ppmp, $actor, $ifMatch, function (FinalPpmp $locked) use ($itemId, $reason, $actor, $requestId): void {
            $item = FinalPpmpItem::query()->where('final_ppmp_id', $locked->id)->findOrFail($itemId);
            $this->audit($actor, 'budget.final_ppmp.item_removed', $locked, $item->only(['description', 'amount', 'fund_id']), null, trim($reason), $requestId);
            $item->delete();
        });
    }

    public function attachDocument(FinalPpmp $ppmp, string $kind, UploadedFile $file, User $actor, ?string $requestId): void
    {
        $this->authorization->authorize($actor, 'budget.final_ppmp.manage', (int) $ppmp->office_id, 'budget');
        $this->attachments->attachToRecord('final_ppmp', $ppmp->id, $kind, null, (int) $ppmp->office_id, $file, $actor, $requestId);
    }

    /**
     * Problems that stop submission or approval: lines without a fund, or
     * amounts above the division's allocation in total or on any fund.
     *
     * @return list<string>
     */
    public function problems(FinalPpmp $ppmp): array
    {
        $items = $ppmp->items()->get();

        if ($items->isEmpty()) {
            return ['Add at least one item.'];
        }

        if ($items->contains(static fn (FinalPpmpItem $item): bool => $item->fund_id === null)) {
            return ['Choose the fund of every line.'];
        }

        $fy = (int) $ppmp->fiscal_year;
        $division = (int) $ppmp->office_id;
        $allocated = $this->balances->allocatedToDivision($fy, $division);
        $total = $this->balances->sum($items->pluck('amount')->all());
        $problems = [];

        if (bccomp($total, $allocated, 2) > 0) {
            $problems[] = sprintf('The total of %s exceeds the division\'s confirmed allocation of %s by %s.', number_format((float) $total, 2), number_format((float) $allocated, 2), number_format((float) bcsub($total, $allocated, 2), 2));
        }

        foreach ($items->groupBy('fund_id') as $fundId => $fundItems) {
            $fundTotal = $this->balances->sum($fundItems->pluck('amount')->all());
            $line = $this->balances->allocatedToDivision($fy, $division, (string) $fundId);

            if (bccomp($fundTotal, $line, 2) > 0) {
                $problems[] = sprintf('Items charged to %s total %s, above the division\'s allocation of %s on that fund.', Fund::query()->find($fundId)?->title ?? 'a fund', number_format((float) $fundTotal, 2), number_format((float) $line, 2));
            }
        }

        return $problems;
    }

    public function find(string $id): FinalPpmp
    {
        return FinalPpmp::query()->with(['items', 'workflowInstance.definition', 'supersededBy'])->findOrFail($id);
    }

    private function editing(FinalPpmp $ppmp, User $actor, ?string $ifMatch, callable $change): FinalPpmp
    {
        $this->authorization->authorize($actor, 'budget.final_ppmp.manage', (int) $ppmp->office_id, 'budget');

        return DB::transaction(function () use ($ppmp, $ifMatch, $change): FinalPpmp {
            $locked = FinalPpmp::query()->with('workflowInstance')->whereKey($ppmp->id)->lockForUpdate()->firstOrFail();
            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatch);

            if (! in_array($locked->workflowInstance->current_state, self::EDITABLE, true)) {
                throw new BusinessValidationException('FINAL_PPMP_NOT_EDITABLE', 'Only a draft or returned Final PPMP can be changed.', ['final_ppmp' => ['Revise the approved version to change it.']]);
            }

            $change($locked);
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            return $this->find($locked->id);
        });
    }

    private function newVersion(int $fiscalYear, Office $division, int $version, ?string $supersedesId, ?string $note, User $actor, ?string $appId): FinalPpmp
    {
        $definition = WorkflowDefinition::query()->where('code', self::WORKFLOW)->where('status', 'active')->orderByDesc('version')->firstOrFail();
        $id = Ulid::generate()->toString();

        $instance = WorkflowInstance::query()->create([
            'id' => Ulid::generate()->toString(),
            'workflow_definition_id' => $definition->id,
            'definition_version' => $definition->version,
            'entity_type' => 'final_ppmp',
            'entity_id' => $id,
            'current_state' => $definition->schema()->initialState,
            'office_id' => $division->id,
            'record_version' => 1,
        ]);

        return FinalPpmp::query()->create([
            'id' => $id,
            'fiscal_year' => $fiscalYear,
            'office_id' => $division->id,
            'business_number' => sprintf('FPPMP-%d-%s-%02d', $fiscalYear, $division->code, $version),
            'version_number' => $version,
            'supersedes_id' => $supersedesId,
            'revision_note' => $note,
            'workflow_instance_id' => $instance->id,
            'source_app_version_id' => $appId,
            'created_by' => $actor->id,
            'record_version' => 1,
        ]);
    }

    private function assertNothingInProgress(int $fiscalYear, int $divisionId): void
    {
        $inProgress = FinalPpmp::query()
            ->where('fiscal_year', $fiscalYear)
            ->where('office_id', $divisionId)
            ->whereHas('workflowInstance', static fn ($query) => $query->whereIn('current_state', ['draft', 'submitted', 'returned']))
            ->first();

        if ($inProgress !== null) {
            throw new BusinessValidationException('FINAL_PPMP_IN_PROGRESS', $inProgress->business_number.' is still in progress. Finish it before starting another version.', ['final_ppmp' => ['Finish the version in progress.']]);
        }
    }

    /** The division's allocated fund of the line's class, or any recorded fund of that class. */
    private function fundFor(int $fiscalYear, int $divisionId, string $class): ?string
    {
        $funds = Fund::query()->where('fiscal_year', $fiscalYear)->where('status', 'recorded')->where('class_code', $class)->orderBy('business_number')->get();

        foreach ($funds as $fund) {
            if (bccomp($this->balances->allocatedToDivision($fiscalYear, $divisionId, $fund->id), '0', 2) > 0) {
                return $fund->id;
            }
        }

        return $funds->first()?->id;
    }

    /**
     * @param  array<string, mixed>|null  $old
     * @param  array<string, mixed>|null  $new
     */
    private function audit(User $actor, string $action, FinalPpmp $ppmp, ?array $old, ?array $new, ?string $reason, ?string $requestId): void
    {
        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: $action,
            entityType: 'final_ppmp',
            entityId: $ppmp->id,
            officeId: $ppmp->office_id,
            oldData: $old,
            newData: $new,
            reason: $reason,
            requestId: $requestId,
        ));
    }
}

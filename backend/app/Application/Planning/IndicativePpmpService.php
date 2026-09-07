<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\IndicativePpmpStatus;
use App\Domain\Planning\PpmpScope;
use App\Domain\Planning\ProposalStructureType;
use App\Models\BudgetCall;
use App\Models\IndicativePpmpItem;
use App\Models\IndicativePpmpVersion;
use App\Models\Office;
use App\Models\ProjectProposal;
use App\Models\User;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Ulid;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

final class IndicativePpmpService
{
    public function __construct(
        private readonly AuditEventRecorder $auditRecorder,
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
            $officeId = Office::query()->where('code', 'BRHMC')->firstOrFail()->id;
        } elseif ($officeId === null) {
            throw new BusinessValidationException(
                'OFFICE_REQUIRED',
                'A division office is required for a division Indicative PPMP.',
                ['office_id' => ['Office is required.']],
            );
        } else {
            Office::query()->findOrFail($officeId);
        }

        $existing = IndicativePpmpVersion::query()
            ->where('budget_call_id', $budgetCallId)
            ->where('office_id', $officeId)
            ->where('scope', $scope->value)
            ->first();

        if ($existing !== null) {
            throw new BusinessValidationException(
                'PPMP_VERSION_EXISTS',
                'An Indicative PPMP already exists for this Budget Call and scope.',
                ['ppmp' => ['Use the existing PPMP or create a controlled revision when supported.']],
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

        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: 'planning.ppmp.version.created',
            entityType: 'indicative_ppmp_version',
            entityId: $version->id,
            officeId: $officeId,
            newData: [
                'budget_call_id' => $budgetCallId,
                'scope' => $scope->value,
            ],
            requestId: $requestId,
        ));

        return $version->load(['office', 'budgetCall']);
    }

    public function consolidate(
        IndicativePpmpVersion $version,
        User $actor,
        ?string $requestId,
        ?string $ifMatchHeader,
    ): IndicativePpmpVersion {
        return DB::transaction(function () use ($version, $actor, $requestId, $ifMatchHeader): IndicativePpmpVersion {
            $locked = IndicativePpmpVersion::query()
                ->whereKey($version->id)
                ->lockForUpdate()
                ->firstOrFail();

            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatchHeader);

            $eligible = $this->eligibleApprovedProposals($locked);

            if ($eligible->isEmpty()) {
                throw new BusinessValidationException(
                    'PPMP_NO_ELIGIBLE_PROPOSALS',
                    'No approved proposals are available to consolidate.',
                    ['proposals' => ['Approve project proposals before consolidating the PPMP.']],
                );
            }

            $existingKeys = IndicativePpmpItem::query()
                ->where('indicative_ppmp_version_id', $locked->id)
                ->get()
                ->map(fn (IndicativePpmpItem $item): string => $this->sourceKey(
                    $item->project_proposal_id,
                    $item->project_proposal_item_id,
                ))
                ->all();

            $nextLine = (int) IndicativePpmpItem::query()
                ->where('indicative_ppmp_version_id', $locked->id)
                ->max('line_number');

            $added = 0;

            foreach ($eligible as $proposal) {
                $added += $this->addProposalItems($locked, $proposal, $existingKeys, $nextLine);
                $nextLine = (int) IndicativePpmpItem::query()
                    ->where('indicative_ppmp_version_id', $locked->id)
                    ->max('line_number');
            }

            if ($added === 0) {
                throw new BusinessValidationException(
                    'PPMP_ALREADY_CURRENT',
                    'All eligible approved proposals are already included in this PPMP.',
                    ['items' => ['No new items to consolidate.']],
                );
            }

            $locked->status = IndicativePpmpStatus::Consolidated->value;
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.ppmp.consolidated',
                entityType: 'indicative_ppmp_version',
                entityId: $locked->id,
                officeId: $locked->office_id,
                newData: [
                    'items_added' => $added,
                    'budget_call_id' => $locked->budget_call_id,
                    'scope' => $locked->scope,
                ],
                requestId: $requestId,
            ));

            return $locked->load(['items.projectProposal', 'items.projectProposalItem', 'office', 'budgetCall']);
        });
    }

    public function find(string $ppmpId): IndicativePpmpVersion
    {
        return IndicativePpmpVersion::query()
            ->with(['items.projectProposal', 'items.projectProposalItem', 'office', 'budgetCall'])
            ->findOrFail($ppmpId);
    }

    /** @return Collection<int, IndicativePpmpVersion> */
    public function listForBudgetCall(string $budgetCallId, ?PpmpScope $scope = null): Collection
    {
        $query = IndicativePpmpVersion::query()
            ->with(['office'])
            ->where('budget_call_id', $budgetCallId)
            ->orderBy('scope')
            ->orderBy('office_id');

        if ($scope !== null) {
            $query->where('scope', $scope->value);
        }

        return $query->get();
    }

    /** @return Collection<int, ProjectProposal> */
    private function eligibleApprovedProposals(IndicativePpmpVersion $version): Collection
    {
        $query = ProjectProposal::query()
            ->with(['items', 'workflowInstance'])
            ->where('budget_call_id', $version->budget_call_id)
            ->whereHas('workflowInstance', fn ($builder) => $builder->where('current_state', 'approved'));

        if ($version->scope === PpmpScope::Division->value) {
            $query->where('office_id', $version->office_id);
        }

        return $query->orderBy('business_number')->get();
    }

    /** @param  list<string>  $existingKeys */
    private function addProposalItems(
        IndicativePpmpVersion $version,
        ProjectProposal $proposal,
        array &$existingKeys,
        int $lineNumber,
    ): int {
        $added = 0;

        if ($proposal->structure_type === ProposalStructureType::MultiItem->value) {
            foreach ($proposal->items as $item) {
                $key = $this->sourceKey($proposal->id, $item->id);

                if (in_array($key, $existingKeys, true)) {
                    continue;
                }

                $lineNumber++;
                IndicativePpmpItem::query()->create([
                    'id' => Ulid::generate()->toString(),
                    'indicative_ppmp_version_id' => $version->id,
                    'project_proposal_id' => $proposal->id,
                    'project_proposal_item_id' => $item->id,
                    'line_number' => $lineNumber,
                    'description' => $item->title,
                    'amount' => $item->estimated_amount,
                    'currency' => $proposal->currency,
                ]);

                $existingKeys[] = $key;
                $added++;
            }

            return $added;
        }

        $key = $this->sourceKey($proposal->id, null);

        if (in_array($key, $existingKeys, true)) {
            return 0;
        }

        IndicativePpmpItem::query()->create([
            'id' => Ulid::generate()->toString(),
            'indicative_ppmp_version_id' => $version->id,
            'project_proposal_id' => $proposal->id,
            'project_proposal_item_id' => null,
            'line_number' => $lineNumber + 1,
            'description' => $proposal->title,
            'amount' => $proposal->total_estimated_amount,
            'currency' => $proposal->currency,
        ]);

        $existingKeys[] = $key;

        return 1;
    }

    private function sourceKey(string $proposalId, ?int $itemId): string
    {
        return $proposalId.':'.($itemId ?? 'single');
    }
}

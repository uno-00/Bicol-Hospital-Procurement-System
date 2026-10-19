<?php

declare(strict_types=1);

namespace App\Application\Budget;

use App\Application\Identity\OfficeScopeChecker;
use App\Application\Identity\PermissionResolver;
use App\Models\FinalApp;
use App\Models\FinalAppItem;
use App\Models\FinalPpmp;
use App\Models\FinalPpmpItem;
use App\Models\Fund;
use App\Models\FundAllocation;
use App\Models\FundAllocationLine;
use App\Models\User;

/**
 * Read model for the Phase 2 screens, shaped like the records they render.
 * Offices by code and people by email; history from the audit trail.
 * CAFs and the Purchase Request and CAF ledger entries come from Phase 3.
 */
final class BudgetWorkspaceQuery
{
    public function __construct(
        private readonly PermissionResolver $permissions,
        private readonly OfficeScopeChecker $scope,
        private readonly BudgetBalances $balances,
        private readonly WorkspaceFormatting $format,
        private readonly \App\Application\Procurement\ProcurementWorkspaceQuery $procurement,
    ) {}

    /** @return array<string, mixed> */
    public function for(User $actor): array
    {
        $can = fn (string $permission): bool => $this->permissions->hasPermission($actor, $permission);
        $inScope = fn (?int $officeId): bool => $this->scope->allows($actor, $officeId);
        $seesAllocations = $can('budget.allocation.view') || $can('budget.allocation.create') || $can('budget.allocation.confirm');

        return [
            'collections' => [
                'funds' => $can('budget.fund.view') || $seesAllocations ? $this->funds() : [],
                'allocations' => $seesAllocations ? $this->allocations($actor) : [],
                'finalPpmps' => $seesAllocations || $can('budget.final_ppmp.manage') || $can('planning.app.view') ? $this->finalPpmps($actor) : [],
                'finalApps' => $can('planning.app.view') ? $this->finalApps() : [],
                'ledgerEntries' => $can('budget.balance.view') || $can('budget.caf.view') ? $this->procurement->ledger($inScope) : [],
                'cafs' => $can('budget.caf.view') ? $this->procurement->cafs($inScope) : [],
            ],
        ];
    }

    /** @return list<array<string, mixed>> */
    private function funds(): array
    {
        return Fund::query()->orderBy('fiscal_year')->orderBy('business_number')->get()->map(function (Fund $fund): array {
            $allocated = $this->balances->allocatedFromFund($fund->id);

            return [
                'id' => $fund->id,
                'status' => $fund->status === 'recorded' && bccomp($allocated, '0', 2) > 0 ? 'allocated' : $fund->status,
                'officeId' => null,
                'number' => $fund->business_number,
                'title' => $fund->title,
                'fiscalYear' => (int) $fund->fiscal_year,
                'source' => $fund->source,
                'classification' => $fund->classification,
                'classCode' => $fund->class_code,
                'legalBasis' => (string) $fund->legal_basis,
                'allotmentRef' => (string) $fund->allotment_ref,
                'amount' => (string) $fund->amount,
                'awaitingEnactment' => (bool) $fund->awaiting_enactment,
                'availableUntil' => $fund->available_until?->format('Y-m-d'),
                'description' => (string) $fund->description,
                'recordedById' => $this->format->email($fund->recorded_by),
                'recordedAt' => $this->format->iso($fund->recorded_at),
                'allocatedAmount' => $allocated,
                'documents' => $this->format->documents('fund', $fund->id),
                'recordVersion' => (int) $fund->record_version,
                'history' => $this->format->history('fund', $fund->id),
                'createdAt' => $this->format->iso($fund->created_at),
                'updatedAt' => $this->format->iso($fund->updated_at),
            ];
        })->all();
    }

    /** @return list<array<string, mixed>> */
    private function allocations(User $actor): array
    {
        return FundAllocation::query()->with(['lines', 'workflowInstance'])->orderBy('business_number')->get()
            ->filter(fn (FundAllocation $allocation): bool => $this->scope->allows($actor, (int) $allocation->office_id))
            ->map(function (FundAllocation $allocation): array {
                $lines = $allocation->lines->map(static fn (FundAllocationLine $line): array => ['fundId' => $line->fund_id, 'amount' => (string) $line->amount])->all();

                return [
                    'id' => $allocation->id,
                    'status' => $allocation->workflowInstance->current_state,
                    'officeId' => $this->format->officeCode($allocation->office_id),
                    'number' => $allocation->business_number,
                    'title' => $allocation->title,
                    'fiscalYear' => (int) $allocation->fiscal_year,
                    'kind' => $allocation->kind,
                    'purpose' => (string) $allocation->purpose,
                    'requestedAmount' => (string) $allocation->requested_amount,
                    'lines' => $lines,
                    'amount' => $this->balances->sum(array_column($lines, 'amount')),
                    'confirmedLines' => $allocation->confirmed_lines,
                    'confirmedAmount' => $allocation->confirmed_amount === null ? null : (string) $allocation->confirmed_amount,
                    'preparedById' => $this->format->email($allocation->created_by),
                    'confirmedById' => $this->format->email($allocation->confirmed_by),
                    'confirmedAt' => $this->format->iso($allocation->confirmed_at),
                    'recordVersion' => (int) $allocation->record_version,
                    'workflowRecordVersion' => (int) $allocation->workflowInstance->record_version,
                    'history' => $this->format->history('fund_allocation', $allocation->id),
                    'createdAt' => $this->format->iso($allocation->created_at),
                    'updatedAt' => $this->format->iso($allocation->updated_at),
                ];
            })->values()->all();
    }

    /** @return list<array<string, mixed>> */
    private function finalPpmps(User $actor): array
    {
        $all = FinalPpmp::query()->with(['items', 'workflowInstance.transitions'])->orderBy('business_number')->get();
        $approvedSuccessor = [];

        foreach ($all as $ppmp) {
            if ($ppmp->supersedes_id !== null && $ppmp->workflowInstance->current_state === 'approved') {
                $approvedSuccessor[$ppmp->supersedes_id] = $ppmp->id;
            }
        }

        return $all
            ->filter(fn (FinalPpmp $ppmp): bool => $this->scope->allows($actor, (int) $ppmp->office_id) || $this->permissions->hasPermission($actor, 'planning.app.view'))
            ->map(function (FinalPpmp $ppmp) use ($approvedSuccessor): array {
                $approved = $ppmp->workflowInstance->transitions->where('to_state', 'approved')->sortBy('occurred_at')->last();

                return [
                    'id' => $ppmp->id,
                    'status' => $ppmp->workflowInstance->current_state,
                    'officeId' => $this->format->officeCode($ppmp->office_id),
                    'number' => $ppmp->business_number,
                    'title' => 'Final PPMP and WFP FY '.$ppmp->fiscal_year,
                    'fiscalYear' => (int) $ppmp->fiscal_year,
                    'version' => (int) $ppmp->version_number,
                    'revisionNote' => $ppmp->revision_note,
                    'items' => $ppmp->items->map(fn (FinalPpmpItem $item): array => [
                        'id' => $item->id,
                        'officeId' => $this->format->officeCode($item->office_id),
                        'description' => $item->description,
                        'category' => $item->category,
                        'unit' => $item->unit,
                        'quantity' => (float) $item->quantity,
                        'unitCost' => (string) $item->unit_cost,
                        'amount' => (string) $item->amount,
                        'fundId' => (string) $item->fund_id,
                        'quarter' => $item->quarter,
                        'modeLabel' => $item->mode_label ?? 'For BAC recommendation',
                        'proposalId' => $item->project_proposal_id,
                    ])->all(),
                    'preparedById' => $this->format->email($ppmp->created_by),
                    'preparedByName' => $this->format->name($ppmp->created_by) ?? '',
                    'approvedById' => $this->format->email($approved?->actor_id),
                    'approvedAt' => $this->format->iso($approved?->occurred_at),
                    'supersedesId' => $ppmp->supersedes_id,
                    'supersededById' => $approvedSuccessor[$ppmp->id] ?? null,
                    'documents' => $this->format->documents('final_ppmp', $ppmp->id),
                    'recordVersion' => (int) $ppmp->record_version,
                    'workflowRecordVersion' => (int) $ppmp->workflowInstance->record_version,
                    'history' => $this->format->history('final_ppmp', $ppmp->id),
                    'createdAt' => $this->format->iso($ppmp->created_at),
                    'updatedAt' => $this->format->iso($ppmp->updated_at),
                ];
            })->values()->all();
    }

    /** @return list<array<string, mixed>> */
    private function finalApps(): array
    {
        $all = FinalApp::query()->with(['items', 'workflowInstance.transitions'])->orderBy('version_number')->get();
        $lockedSuccessor = [];

        foreach ($all as $app) {
            if ($app->supersedes_id !== null && $app->workflowInstance->current_state === 'locked') {
                $lockedSuccessor[$app->supersedes_id] = $app->id;
            }
        }

        return $all->map(function (FinalApp $app) use ($lockedSuccessor): array {
            $approved = $app->workflowInstance->transitions->where('to_state', 'approved')->sortBy('occurred_at')->last();

            return [
                'id' => $app->id,
                'status' => $app->workflowInstance->current_state,
                'officeId' => null,
                'number' => $app->business_number,
                'title' => 'Final Consolidated APP FY '.$app->fiscal_year,
                'fiscalYear' => (int) $app->fiscal_year,
                'version' => (int) $app->version_number,
                'items' => $app->items->map(fn (FinalAppItem $item): array => [
                    'id' => $item->id,
                    'ppmpItemId' => $item->final_ppmp_item_id,
                    'finalPpmpId' => $item->final_ppmp_id,
                    'divisionId' => $this->format->officeCode($item->division_id),
                    'officeId' => $this->format->officeCode($item->office_id),
                    'description' => $item->description,
                    'category' => $item->category,
                    'modeLabel' => $item->mode_label ?? 'For BAC recommendation',
                    'abc' => (string) $item->abc,
                    'quarter' => $item->quarter,
                    'fundId' => (string) $item->fund_id,
                ])->all(),
                'sourcePpmpIds' => $app->source_final_ppmp_ids,
                'revisionNote' => $app->revision_note,
                'preparedById' => $this->format->email($app->created_by),
                'approvedById' => $this->format->email($approved?->actor_id),
                'approvedAt' => $this->format->iso($approved?->occurred_at),
                'lockedById' => $this->format->email($app->locked_by),
                'lockedAt' => $this->format->iso($app->locked_at),
                'contentHash' => $app->content_hash,
                'supersedesId' => $app->supersedes_id,
                'supersededById' => $lockedSuccessor[$app->id] ?? null,
                'documents' => $this->format->documents('final_app', $app->id),
                'workflowRecordVersion' => (int) $app->workflowInstance->record_version,
                'history' => $this->format->history('final_app', $app->id),
                'createdAt' => $this->format->iso($app->created_at),
                'updatedAt' => $this->format->iso($app->updated_at),
            ];
        })->all();
    }
}

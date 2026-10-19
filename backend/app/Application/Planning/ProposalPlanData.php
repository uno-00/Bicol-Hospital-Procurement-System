<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Models\Office;
use App\Models\ProjectProposal;
use App\Models\ProposalPlanningSection;

/**
 * Turns a stored proposal into the plain array PlanLineBuilder works on,
 * and answers which division an office belongs to.
 */
final class ProposalPlanData
{
    /** @var array<int, ?int>|null office id => parent id */
    private ?array $parents = null;

    private ?int $rootId = null;

    /** @return array<string, mixed> */
    public function of(ProjectProposal $proposal): array
    {
        $proposal->loadMissing(['items', 'yearAmounts', 'planningSections', 'budgetCall']);
        $details = $proposal->details ?? [];
        $items = $proposal->items->map(static fn ($item): array => [
            'expense_class' => $item->expense_class,
            'quantity' => $item->quantity,
            'unit' => $item->unit,
            'amount' => (string) $item->estimated_amount,
        ])->all();

        $expenseClass = $details['expenseClass'] ?? null;

        if ($expenseClass === null) {
            $totals = \App\Domain\Planning\PlanLineBuilder::classTotals($items);
            $expenseClass = bccomp($totals['CO'], $totals['MOOE'], 2) > 0 ? 'CO' : 'MOOE';
        }

        /** @var ProposalPlanningSection|null $wfp */
        $wfp = $proposal->planningSections->firstWhere('section_type', 'wfp');
        $wfpContent = $wfp?->content ?? [];

        return [
            'id' => $proposal->id,
            'number' => $proposal->business_number,
            'office_id' => $proposal->office_id,
            'office_order' => (int) $proposal->office_id,
            'title' => $proposal->title,
            'category' => $details['category'] ?? 'General',
            'fiscal_year' => (int) $proposal->budgetCall->fiscal_year,
            'expense_class' => $expenseClass,
            'expense_classes' => array_values($details['expenseClasses'] ?? [$expenseClass]),
            'estimated_amount' => (string) $proposal->total_estimated_amount,
            'target_quarter' => $details['targetQuarter'] ?? 'Q1',
            'requires_myca' => (bool) $proposal->requires_myca,
            'items' => array_map(static fn (array $item): array => [...$item, 'expense_class' => $item['expense_class'] ?? $expenseClass], $items),
            'year_amounts' => $proposal->yearAmounts->map(static fn ($year): array => [
                'fiscal_year' => (int) $year->fiscal_year,
                'amount' => (string) $year->amount,
            ])->all(),
            'wfp_fund_source' => (string) ($wfpContent['fundSource'] ?? ''),
            'wfp_quarters' => array_values($wfpContent['quarters'] ?? []),
            'wfp_physical_targets' => (string) ($wfpContent['physicalTargets'] ?? ''),
        ];
    }

    /** The division an office rolls up to: its ancestor directly under the agency. */
    public function divisionOf(?int $officeId): ?int
    {
        if ($officeId === null) {
            return null;
        }

        $this->loadTree();
        $current = $officeId;

        while ($current !== null && isset($this->parents[$current])) {
            if ($this->parents[$current] === $this->rootId) {
                return $current;
            }

            $current = $this->parents[$current];
        }

        return null;
    }

    public function isDivision(int $officeId): bool
    {
        $this->loadTree();

        return ($this->parents[$officeId] ?? null) === $this->rootId && $this->rootId !== null;
    }

    public function rootId(): int
    {
        $this->loadTree();

        return (int) $this->rootId;
    }

    private function loadTree(): void
    {
        if ($this->parents !== null) {
            return;
        }

        $this->parents = Office::query()->pluck('parent_id', 'id')->map(static fn ($parent): ?int => $parent === null ? null : (int) $parent)->all();
        $this->rootId = (int) Office::query()->where('code', 'BRHMC')->value('id');
    }
}

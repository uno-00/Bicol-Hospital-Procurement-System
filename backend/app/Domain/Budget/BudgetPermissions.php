<?php

declare(strict_types=1);

namespace App\Domain\Budget;

/** Phase 2 permissions, as listed in docs/10-permission-catalog.md §7. */
final class BudgetPermissions
{
    /** @return list<array{code: string, name: string, requires_step_up?: bool, forbidden_for_platform_admin?: bool}> */
    public static function definitions(): array
    {
        return [
            ['code' => 'budget.fund.view', 'name' => 'View funds and GAA records'],
            ['code' => 'budget.fund.record', 'name' => 'Record a fund or GAA'],
            ['code' => 'budget.fund.update', 'name' => 'Amend fund details before allocation'],
            ['code' => 'budget.allocation.view', 'name' => 'View allocations and remaining balance'],
            ['code' => 'budget.allocation.create', 'name' => 'Create a division allocation'],
            ['code' => 'budget.allocation.confirm', 'name' => 'Confirm an allocation', 'forbidden_for_platform_admin' => true],
            ['code' => 'budget.allocation.revise', 'name' => 'Revise a confirmed allocation, subject to policy'],
            ['code' => 'budget.balance.view', 'name' => 'View balances and utilisation'],
            ['code' => 'budget.validation.run', 'name' => 'Run a funding availability check'],
            ['code' => 'budget.validation.view', 'name' => 'View funding validation evidence'],
            ['code' => 'budget.final_ppmp.manage', 'name' => 'Prepare a Final PPMP and WFP'],
            ['code' => 'budget.final_ppmp.approve', 'name' => 'Approve a Final PPMP and WFP'],
            ['code' => 'budget.supplemental_app.initiate', 'name' => 'Start a Supplemental APP process'],
        ];
    }
}

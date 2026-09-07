<?php

declare(strict_types=1);

namespace App\Domain\Planning;

final class PlanningPermissions
{
    /** @return list<array{code: string, name: string}> */
    public static function definitions(): array
    {
        return [
            ['code' => 'planning.budget_call.view', 'name' => 'View Budget Calls'],
            ['code' => 'planning.budget_call.create', 'name' => 'Create a Budget Call'],
            ['code' => 'planning.budget_call.open', 'name' => 'Open a Budget Call for submissions'],
            ['code' => 'planning.budget_call.close', 'name' => 'Close a Budget Call'],
            ['code' => 'planning.proposal.view', 'name' => 'View project proposals'],
            ['code' => 'planning.proposal.create', 'name' => 'Create a project proposal'],
            ['code' => 'planning.proposal.update', 'name' => 'Edit a draft or returned proposal'],
            ['code' => 'planning.proposal.submit', 'name' => 'Submit a proposal for review'],
            ['code' => 'planning.proposal.endorse', 'name' => 'Endorse a proposal — division level'],
            ['code' => 'planning.proposal.review', 'name' => 'Review a proposal — planning or budget level'],
            ['code' => 'planning.proposal.approve', 'name' => 'Approve a proposal'],
            ['code' => 'planning.proposal.return', 'name' => 'Return a proposal with reason'],
            ['code' => 'planning.proposal.reject', 'name' => 'Reject a proposal with reason'],
            ['code' => 'planning.hgdg.manage', 'name' => 'Maintain HGDG information'],
            ['code' => 'planning.market_scoping.manage', 'name' => 'Maintain market scoping information'],
            ['code' => 'planning.tor.manage', 'name' => 'Create or attach Terms of Reference'],
            ['code' => 'planning.wfp.manage', 'name' => 'Maintain the Work and Financial Plan'],
            ['code' => 'planning.ppmp.view', 'name' => 'View PPMP versions and items'],
            ['code' => 'planning.ppmp.consolidate', 'name' => 'Consolidate an Indicative PPMP'],
            ['code' => 'planning.bp202.generate', 'name' => 'Generate consolidated BP202 and WFP'],
        ];
    }
}

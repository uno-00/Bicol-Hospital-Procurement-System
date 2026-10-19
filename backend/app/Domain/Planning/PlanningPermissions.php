<?php

declare(strict_types=1);

namespace App\Domain\Planning;

final class PlanningPermissions
{
    /** @return list<array{code: string, name: string, requires_step_up?: bool, forbidden_for_platform_admin?: bool}> */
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
            ['code' => 'planning.proposal.discuss', 'name' => 'Post in a proposal discussion thread'],
            ['code' => 'planning.hgdg.manage', 'name' => 'Maintain HGDG information'],
            ['code' => 'planning.market_scoping.manage', 'name' => 'Maintain market scoping information'],
            ['code' => 'planning.tor.manage', 'name' => 'Create or attach Terms of Reference'],
            ['code' => 'planning.wfp.manage', 'name' => 'Maintain the Work and Financial Plan'],
            ['code' => 'planning.ppmp.view', 'name' => 'View PPMP versions and items'],
            ['code' => 'planning.ppmp.prepare_own', 'name' => 'Generate the Indicative PPMP of own office (office scope only)'],
            ['code' => 'planning.ppmp.consolidate', 'name' => 'Consolidate an Indicative PPMP'],
            ['code' => 'planning.ppmp.revise', 'name' => 'Create a controlled PPMP revision'],
            ['code' => 'planning.bp202.view', 'name' => 'View consolidated BP202 and WFP'],
            ['code' => 'planning.bp202.generate', 'name' => 'Generate consolidated BP202 and WFP'],
            ['code' => 'planning.ranking.view', 'name' => 'View rankings and ranking history'],
            ['code' => 'planning.ranking.create', 'name' => 'Create a ranking round'],
            ['code' => 'planning.ranking.record', 'name' => 'Record rankings'],
            ['code' => 'planning.ranking.complete', 'name' => 'Complete a ranking round'],
            ['code' => 'planning.selection.view', 'name' => 'View selection decisions'],
            ['code' => 'planning.selection.record', 'name' => 'Record HoPE selection of projects', 'forbidden_for_platform_admin' => true],
            ['code' => 'planning.app.view', 'name' => 'View APP versions'],
            ['code' => 'planning.app.generate', 'name' => 'Generate an APP from the approved source set'],
            ['code' => 'planning.app.review', 'name' => 'Review an APP before HoPE approval, or return it'],
            ['code' => 'planning.app.approve', 'name' => 'Approve an APP', 'forbidden_for_platform_admin' => true],
            ['code' => 'planning.app.lock', 'name' => 'Lock an approved APP version'],
            ['code' => 'planning.dbm_package.prepare', 'name' => 'Prepare the DBM submission package'],
            ['code' => 'planning.dbm_package.record_submission', 'name' => 'Record an external submission reference'],
        ];
    }
}

<?php

declare(strict_types=1);

namespace App\Domain\Planning;

/**
 * Phase 1 permission bundles per role. They mirror the role bundles in the
 * frontend (frontend/src/mock/access/roles.ts) and BRHMC's returned
 * information request (B2a, B3, C2, C4). Roles are bundles only; nothing
 * authorizes by role name. Still provisional until BRHMC approves the
 * delegation matrix (decision register, open item 11).
 */
final class PlanningRoleBundles
{
    /** @return array<string, array{name: string, permissions: list<string>}> */
    public static function all(): array
    {
        $endUser = [
            'planning.budget_call.view',
            'planning.proposal.view',
            'planning.proposal.create',
            'planning.proposal.update',
            'planning.proposal.submit',
            'planning.proposal.discuss',
            'planning.hgdg.manage',
            'planning.market_scoping.manage',
            'planning.tor.manage',
            'planning.wfp.manage',
            'planning.ppmp.view',
            'planning.ppmp.prepare_own',
            'planning.app.view',
            'document.version.upload',
        ];

        $bundles = [
            'end_user' => ['name' => 'End User / Proponent', 'permissions' => $endUser],
            'project_proponent' => ['name' => 'Project Proponent', 'permissions' => $endUser],
            'division_head' => ['name' => 'Division Head', 'permissions' => [
                'planning.budget_call.view',
                'planning.proposal.view',
                'planning.proposal.endorse',
                'planning.proposal.return',
                'planning.proposal.reject',
                'planning.proposal.discuss',
                'planning.ppmp.view',
                'planning.ppmp.consolidate',
                'planning.app.view',
            ]],
            'planning_officer' => ['name' => 'Planning Officer', 'permissions' => [
                'planning.budget_call.view',
                'planning.proposal.view',
                'planning.proposal.discuss',
                'planning.ppmp.view',
                'planning.ppmp.revise',
                'planning.bp202.view',
                'planning.ranking.view',
                'planning.selection.view',
                'planning.app.view',
                'document.version.upload',
            ]],
            'budget_officer' => ['name' => 'Budget Officer', 'permissions' => [
                'planning.budget_call.view',
                'planning.budget_call.create',
                'planning.budget_call.open',
                'planning.budget_call.close',
                'planning.proposal.view',
                'planning.proposal.review',
                'planning.proposal.approve',
                'planning.proposal.return',
                'planning.proposal.reject',
                'planning.proposal.discuss',
                'planning.ppmp.view',
                'planning.bp202.view',
                'planning.bp202.generate',
                'planning.ranking.view',
                'planning.selection.view',
                'planning.app.view',
                'planning.app.review',
                'planning.dbm_package.prepare',
                'planning.dbm_package.record_submission',
                'document.version.upload',
            ]],
            'bac_secretariat' => ['name' => 'BAC Secretariat', 'permissions' => [
                'planning.budget_call.view',
                'planning.ppmp.view',
                'planning.ppmp.consolidate',
                'planning.bp202.view',
                'planning.ranking.view',
                'planning.selection.view',
                'planning.app.view',
                'planning.app.generate',
                'planning.app.lock',
                'document.version.upload',
                'document.version.approve',
            ]],
            'hope' => ['name' => 'Head of Procuring Entity', 'permissions' => [
                'planning.budget_call.view',
                'planning.proposal.view',
                'planning.ppmp.view',
                'planning.bp202.view',
                'planning.ranking.view',
                'planning.ranking.create',
                'planning.ranking.record',
                'planning.ranking.complete',
                'planning.selection.view',
                'planning.selection.record',
                'planning.app.view',
                'planning.app.approve',
            ]],
            'auditor' => ['name' => 'Auditor (COA)', 'permissions' => [
                'planning.budget_call.view',
                'planning.proposal.view',
                'planning.ppmp.view',
                'planning.bp202.view',
                'planning.ranking.view',
                'planning.selection.view',
                'planning.app.view',
            ]],
            'procurement_officer' => ['name' => 'Procurement Officer', 'permissions' => [
                'planning.app.view',
                'document.version.upload',
            ]],
            'bac_chair' => ['name' => 'BAC Chairperson', 'permissions' => []],
            'bac_member' => ['name' => 'BAC Member', 'permissions' => []],
            'twg_evaluator' => ['name' => 'TWG Evaluator', 'permissions' => []],
            'legal_officer' => ['name' => 'Legal Officer', 'permissions' => []],
            'accountant' => ['name' => 'Accountant', 'permissions' => []],
            'inspection_officer' => ['name' => 'Inspection Officer', 'permissions' => ['document.version.upload']],
            'observer' => ['name' => 'Observer', 'permissions' => []],
        ];

        foreach ([self::budgetGrants(), \App\Domain\Procurement\ProcurementRoleBundles::grants(), \App\Domain\Reporting\ReportingPermissions::grants()] as $grants) {
            foreach ($grants as $role => $permissions) {
                $bundles[$role]['permissions'] = array_values(array_unique([...$bundles[$role]['permissions'], ...$permissions]));
            }
        }

        // Every role reads its own notifications, as in the frontend's every-role bundle (provisional, open item 11).
        foreach ($bundles as $role => $bundle) {
            $bundles[$role]['permissions'] = array_values(array_unique([...$bundle['permissions'], 'notification.own.view']));
        }

        return $bundles;
    }

    /**
     * Phase 2 grants, mirroring the frontend role bundles: Planning records
     * funds and drafts allocations, the Budget Officer confirms them and
     * approves Final PPMPs, divisions prepare Final PPMPs.
     *
     * @return array<string, list<string>>
     */
    private static function budgetGrants(): array
    {
        return [
            'end_user' => ['budget.allocation.view', 'budget.balance.view'],
            'project_proponent' => ['budget.allocation.view', 'budget.balance.view'],
            'division_head' => ['budget.allocation.view', 'budget.balance.view', 'budget.final_ppmp.manage'],
            'planning_officer' => ['budget.fund.view', 'budget.fund.record', 'budget.fund.update', 'budget.allocation.view', 'budget.allocation.create', 'budget.balance.view', 'budget.supplemental_app.initiate'],
            'budget_officer' => ['budget.fund.view', 'budget.allocation.view', 'budget.allocation.confirm', 'budget.allocation.revise', 'budget.balance.view', 'budget.validation.run', 'budget.validation.view', 'budget.final_ppmp.approve'],
            'bac_secretariat' => ['budget.allocation.view'],
            'hope' => ['budget.fund.view', 'budget.allocation.view', 'budget.balance.view'],
            'auditor' => ['budget.fund.view', 'budget.allocation.view', 'budget.balance.view', 'budget.validation.view'],
            'accountant' => ['budget.allocation.view', 'budget.balance.view'],
            'procurement_officer' => [],
        ];
    }
}

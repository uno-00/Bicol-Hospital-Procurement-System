<?php

declare(strict_types=1);

namespace App\Domain\Reporting;

/** Phase 5 permissions, as listed in docs/10-permission-catalog.md §14. */
final class ReportingPermissions
{
    /** @return list<array{code: string, name: string, requires_step_up?: bool, forbidden_for_platform_admin?: bool}> */
    public static function definitions(): array
    {
        return [
            ['code' => 'report.catalog.view', 'name' => 'See which reports are available'],
            ['code' => 'report.operational.run', 'name' => 'Run operational reports'],
            ['code' => 'report.budget.run', 'name' => 'Run budget and utilisation reports'],
            ['code' => 'report.compliance.run', 'name' => 'Run compliance and red-flag reports'],
            ['code' => 'report.audit.run', 'name' => 'Run audit trail reports'],
            ['code' => 'report.export.pdf', 'name' => 'Export to PDF'],
            ['code' => 'report.export.data', 'name' => 'Export to CSV or XLSX'],
            ['code' => 'report.run_history.view', 'name' => 'See who ran which reports'],
            ['code' => 'dashboard.own.view', 'name' => 'View own role dashboard'],
            ['code' => 'dashboard.management.view', 'name' => 'View management dashboards'],
        ];
    }

    /**
     * Grants mirrored from the frontend role bundles. The frontend treats the
     * report catalogue and the own dashboard as implied, so every role that can
     * run any report also gets report.catalog.view and dashboard.own.view.
     * Provisional until BRHMC approves the delegation matrix (open item 11).
     *
     * @return array<string, list<string>>
     */
    public static function grants(): array
    {
        $grants = [
            'end_user' => ['report.operational.run'],
            'project_proponent' => ['report.operational.run'],
            'division_head' => ['report.operational.run', 'report.budget.run'],
            'planning_officer' => ['report.operational.run', 'report.budget.run', 'report.export.pdf', 'report.export.data'],
            'budget_officer' => ['report.budget.run', 'report.export.pdf', 'report.export.data'],
            'bac_secretariat' => ['report.operational.run', 'report.compliance.run', 'report.export.pdf', 'report.export.data'],
            'bac_chair' => ['report.operational.run', 'report.compliance.run'],
            'bac_member' => ['report.operational.run'],
            'procurement_officer' => ['report.operational.run', 'report.export.data'],
            'legal_officer' => ['report.compliance.run'],
            'accountant' => ['report.budget.run', 'report.export.data'],
            'inspection_officer' => ['report.operational.run'],
            'hope' => ['dashboard.management.view', 'report.operational.run', 'report.budget.run', 'report.compliance.run', 'report.export.pdf', 'report.export.data'],
            'auditor' => ['report.operational.run', 'report.budget.run', 'report.compliance.run', 'report.audit.run', 'report.export.pdf', 'report.export.data', 'report.run_history.view', 'dashboard.management.view'],
        ];

        return array_map(static fn (array $permissions): array => [...$permissions, 'report.catalog.view', 'dashboard.own.view'], $grants);
    }
}

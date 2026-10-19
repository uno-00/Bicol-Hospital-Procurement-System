<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domain\Budget\BudgetPermissions;
use App\Models\Module;
use App\Models\NotificationEventMapping;
use App\Models\NotificationTemplate;
use App\Models\NumberingScheme;
use App\Models\Permission;
use App\Models\WorkflowDefinition;
use Illuminate\Database\Seeder;

/**
 * Phase 2 — Budget Allocation and Final APP: permissions, module, numbering
 * and workflows. Runs before PlanningFoundationSeeder, which assigns the
 * role bundles (PlanningRoleBundles) including these permissions.
 */
final class BudgetFoundationSeeder extends Seeder
{
    public function run(): void
    {
        foreach (BudgetPermissions::definitions() as $definition) {
            Permission::query()->updateOrCreate(
                ['code' => $definition['code']],
                [
                    'name' => $definition['name'],
                    'requires_step_up' => $definition['requires_step_up'] ?? false,
                    'forbidden_for_platform_admin' => $definition['forbidden_for_platform_admin'] ?? false,
                ],
            );
        }

        Module::query()->updateOrCreate(['code' => 'budget'], ['name' => 'Budget Allocation and Final APP', 'is_enabled' => true]);

        foreach ([
            'budget.fund' => ['Fund Number', '{prefix}-{fiscal_year}-{sequence:2}', 'FUND'],
            'budget.ledger' => ['Fund Ledger Entry Number', '{prefix}-{fiscal_year}-{sequence:4}', 'LED'],
            'budget.allocation' => ['Allocation Number', '{prefix}-{fiscal_year}-{sequence:2}', 'ALLOC'],
        ] as $code => [$name, $template, $prefix]) {
            NumberingScheme::query()->updateOrCreate(
                ['code' => $code],
                ['name' => $name, 'format_template' => $template, 'scope' => 'agency', 'reset_period' => 'fiscal_year', 'config' => ['prefix' => $prefix], 'status' => 'active'],
            );
        }

        $this->workflow('budget.allocation', 'Division Allocation', [
            ['code' => 'submit', 'from' => 'draft', 'to' => 'for_confirmation', 'permission' => 'budget.allocation.create', 'gates' => ['budget.allocation.lines_valid'], 'assignment_role' => 'budget_officer'],
            ['code' => 'confirm', 'from' => 'for_confirmation', 'to' => 'confirmed', 'permission' => 'budget.allocation.confirm', 'gates' => ['budget.allocation.lines_valid'], 'forbids_same_actor_after' => ['submit', 'resubmit']],
            ['code' => 'return', 'from' => 'for_confirmation', 'to' => 'draft', 'permission' => 'budget.allocation.confirm', 'reason_required' => true],
            ['code' => 'revise', 'from' => 'confirmed', 'to' => 'revision', 'permission' => 'budget.allocation.revise', 'reason_required' => true],
            ['code' => 'resubmit', 'from' => 'revision', 'to' => 'for_confirmation', 'permission' => 'budget.allocation.create', 'gates' => ['budget.allocation.lines_valid'], 'assignment_role' => 'budget_officer'],
        ]);

        $this->workflow('budget.final_ppmp', 'Final PPMP and WFP', [
            ['code' => 'submit', 'from' => 'draft', 'to' => 'submitted', 'permission' => 'budget.final_ppmp.manage', 'gates' => ['budget.final_ppmp.within_allocation'], 'assignment_role' => 'budget_officer'],
            ['code' => 'submit', 'from' => 'returned', 'to' => 'submitted', 'permission' => 'budget.final_ppmp.manage', 'gates' => ['budget.final_ppmp.within_allocation'], 'assignment_role' => 'budget_officer'],
            ['code' => 'approve', 'from' => 'submitted', 'to' => 'approved', 'permission' => 'budget.final_ppmp.approve', 'gates' => ['budget.final_ppmp.within_allocation'], 'forbids_same_actor_after' => ['submit']],
            ['code' => 'return', 'from' => 'submitted', 'to' => 'returned', 'permission' => 'budget.final_ppmp.approve', 'reason_required' => true],
        ]);

        $this->workflow('budget.final_app', 'Final Consolidated APP', [
            ['code' => 'submit', 'from' => 'draft', 'to' => 'for_approval', 'permission' => 'planning.app.generate', 'gates' => ['budget.final_app.sources_current'], 'assignment_role' => 'hope'],
            ['code' => 'approve', 'from' => 'for_approval', 'to' => 'approved', 'permission' => 'planning.app.approve', 'gates' => ['budget.final_app.sources_current'], 'forbids_same_actor_after' => ['submit'], 'assignment_role' => 'bac_secretariat'],
            ['code' => 'return', 'from' => 'for_approval', 'to' => 'draft', 'permission' => 'planning.app.approve', 'reason_required' => true],
            ['code' => 'lock', 'from' => 'approved', 'to' => 'locked', 'permission' => 'planning.app.lock'],
        ]);

        foreach ([
            ['workflow.budget.allocation.submit', 'Allocation awaiting confirmation', 'role:budget_officer'],
            ['workflow.budget.allocation.resubmit', 'Revised allocation awaiting confirmation', 'role:budget_officer'],
            ['workflow.budget.allocation.confirm', 'Division allocation confirmed', 'role:division_head'],
            ['workflow.budget.final_ppmp.submit', 'Final PPMP awaiting budget approval', 'role:budget_officer'],
            ['workflow.budget.final_ppmp.approve', 'Final PPMP approved', 'role:bac_secretariat'],
            ['workflow.budget.final_ppmp.return', 'Final PPMP returned for correction', 'role:division_head'],
            ['workflow.budget.final_app.submit', 'Final APP awaiting HoPE approval', 'role:hope'],
            ['workflow.budget.final_app.approve', 'Final APP approved — ready to lock', 'role:bac_secretariat'],
        ] as [$event, $subject, $recipients]) {
            $template = NotificationTemplate::query()->updateOrCreate(
                ['code' => $event],
                ['name' => $subject, 'subject_template' => $subject, 'body_template' => '{{actor_name}}: '.$subject.'.', 'status' => 'active'],
            );

            NotificationEventMapping::query()->updateOrCreate(
                ['event_type' => $event],
                ['notification_template_id' => $template->id, 'channels' => ['in_app'], 'recipient_rule' => $recipients, 'enabled' => true],
            );
        }
    }

    /** @param  list<array<string, mixed>>  $transitions */
    private function workflow(string $code, string $name, array $transitions): void
    {
        $initial = 'draft';

        WorkflowDefinition::query()->updateOrCreate(
            ['code' => $code, 'version' => 1],
            ['name' => $name, 'status' => 'active', 'definition' => ['initial_state' => $initial, 'module_code' => 'budget', 'transitions' => $transitions]],
        );
    }
}

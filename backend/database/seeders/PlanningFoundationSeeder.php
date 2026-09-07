<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domain\Identity\AuthStatus;
use App\Domain\Planning\PlanningPermissions;
use App\Models\Module;
use App\Models\NumberingScheme;
use App\Models\Office;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use App\Models\WorkflowDefinition;
use App\Domain\Identity\OfficeScopeType;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

final class PlanningFoundationSeeder extends Seeder
{
    public function run(): void
    {
        foreach (PlanningPermissions::definitions() as $definition) {
            Permission::query()->updateOrCreate(
                ['code' => $definition['code']],
                ['name' => $definition['name']],
            );
        }

        Module::query()->updateOrCreate(
            ['code' => 'planning'],
            ['name' => 'Planning and Indicative APP', 'is_enabled' => true],
        );

        NumberingScheme::query()->updateOrCreate(
            ['code' => 'planning.proposal'],
            [
                'name' => 'Project Proposal Number',
                'format_template' => '{prefix}-{fiscal_year}-{sequence:6}',
                'scope' => 'agency',
                'reset_period' => 'fiscal_year',
                'config' => ['prefix' => 'PROP'],
                'status' => 'active',
            ],
        );

        WorkflowDefinition::query()->updateOrCreate(
            ['code' => 'planning.proposal', 'version' => 1],
            [
                'name' => 'Project Proposal Review',
                'status' => 'active',
                'definition' => [
                    'initial_state' => 'draft',
                    'module_code' => 'planning',
                    'transitions' => [
                        [
                            'code' => 'submit',
                            'from' => 'draft',
                            'to' => 'submitted',
                            'permission' => 'planning.proposal.submit',
                            'gates' => ['planning.budget_call.open', 'planning.proposal.submission_ready'],
                            'assignment_role' => 'division_head',
                        ],
                        [
                            'code' => 'submit',
                            'from' => 'returned',
                            'to' => 'submitted',
                            'permission' => 'planning.proposal.submit',
                            'gates' => ['planning.budget_call.open', 'planning.proposal.submission_ready'],
                            'assignment_role' => 'division_head',
                        ],
                        [
                            'code' => 'endorse',
                            'from' => 'submitted',
                            'to' => 'endorsed',
                            'permission' => 'planning.proposal.endorse',
                            'forbids_same_actor_after' => ['submit'],
                            'assignment_role' => 'planning_reviewer',
                        ],
                        [
                            'code' => 'return',
                            'from' => 'submitted',
                            'to' => 'returned',
                            'permission' => 'planning.proposal.return',
                            'forbids_same_actor_after' => ['submit'],
                        ],
                        [
                            'code' => 'reject',
                            'from' => 'submitted',
                            'to' => 'rejected',
                            'permission' => 'planning.proposal.reject',
                            'forbids_same_actor_after' => ['submit'],
                        ],
                        [
                            'code' => 'approve',
                            'from' => 'endorsed',
                            'to' => 'approved',
                            'permission' => 'planning.proposal.approve',
                            'forbids_same_actor_after' => ['submit', 'endorse'],
                        ],
                        [
                            'code' => 'reject',
                            'from' => 'endorsed',
                            'to' => 'rejected',
                            'permission' => 'planning.proposal.reject',
                            'forbids_same_actor_after' => ['submit', 'endorse'],
                        ],
                    ],
                ],
            ],
        );

        $rootOffice = Office::query()->where('code', 'BRHMC')->firstOrFail();
        $planningOffice = Office::query()->where('code', 'PLANNING')->firstOrFail();

        $endUserOffice = Office::query()->updateOrCreate(
            ['code' => 'MED-SVC'],
            [
                'parent_id' => $rootOffice->id,
                'name' => 'Medical Services Division',
                'type' => 'division',
                'status' => 'active',
            ],
        );

        $planningOfficerRole = Role::query()->updateOrCreate(
            ['code' => 'planning_officer'],
            ['name' => 'Planning Officer', 'is_platform_admin' => false, 'status' => 'active'],
        );

        $planningOfficerRole->permissions()->sync(
            Permission::query()->whereIn('code', [
                'planning.budget_call.view',
                'planning.budget_call.create',
                'planning.budget_call.open',
                'planning.budget_call.close',
                'planning.proposal.view',
                'planning.proposal.approve',
                'planning.proposal.review',
                'planning.proposal.return',
                'planning.proposal.reject',
                'planning.ppmp.view',
                'planning.ppmp.consolidate',
                'planning.bp202.generate',
            ])->pluck('id'),
        );

        $proponentRole = Role::query()->updateOrCreate(
            ['code' => 'project_proponent'],
            ['name' => 'Project Proponent', 'is_platform_admin' => false, 'status' => 'active'],
        );

        $proponentRole->permissions()->sync(
            Permission::query()->whereIn('code', [
                'planning.proposal.view',
                'planning.proposal.create',
                'planning.proposal.update',
                'planning.proposal.submit',
                'planning.hgdg.manage',
                'planning.market_scoping.manage',
                'planning.tor.manage',
                'planning.wfp.manage',
                'document.version.upload',
            ])->pluck('id'),
        );

        $divisionHeadRole = Role::query()->updateOrCreate(
            ['code' => 'division_head'],
            ['name' => 'Division Head', 'is_platform_admin' => false, 'status' => 'active'],
        );

        $divisionHeadRole->permissions()->sync(
            Permission::query()->whereIn('code', [
                'planning.proposal.view',
                'planning.proposal.endorse',
                'planning.proposal.return',
                'planning.proposal.reject',
            ])->pluck('id'),
        );

        $planner = User::query()->where('email', 'planner@bpms.local')->firstOrFail();

        UserRole::query()->updateOrCreate(
            ['user_id' => $planner->id, 'role_id' => $planningOfficerRole->id, 'effective_from' => '2026-01-01'],
            ['effective_to' => null],
        );

        UserOfficeScope::query()->updateOrCreate(
            [
                'user_id' => $planner->id,
                'scope_type' => OfficeScopeType::AgencyWide->value,
                'effective_from' => '2026-01-01',
            ],
            ['office_id' => null, 'effective_to' => null],
        );

        $proponent = User::query()->updateOrCreate(
            ['email' => 'proponent@bpms.local'],
            [
                'name' => 'Project Proponent',
                'password' => Hash::make('password'),
                'office_id' => $endUserOffice->id,
                'auth_status' => AuthStatus::Active,
            ],
        );

        UserRole::query()->updateOrCreate(
            ['user_id' => $proponent->id, 'role_id' => $proponentRole->id, 'effective_from' => '2026-01-01'],
            ['effective_to' => null],
        );

        UserOfficeScope::query()->updateOrCreate(
            [
                'user_id' => $proponent->id,
                'scope_type' => OfficeScopeType::OwnOffice->value,
                'office_id' => $endUserOffice->id,
                'effective_from' => '2026-01-01',
            ],
            ['effective_to' => null],
        );

        $divisionHead = User::query()->updateOrCreate(
            ['email' => 'divisionhead@bpms.local'],
            [
                'name' => 'Division Head',
                'password' => Hash::make('password'),
                'office_id' => $endUserOffice->id,
                'auth_status' => AuthStatus::Active,
            ],
        );

        UserRole::query()->updateOrCreate(
            ['user_id' => $divisionHead->id, 'role_id' => $divisionHeadRole->id, 'effective_from' => '2026-01-01'],
            ['effective_to' => null],
        );

        UserOfficeScope::query()->updateOrCreate(
            [
                'user_id' => $divisionHead->id,
                'scope_type' => OfficeScopeType::OwnOffice->value,
                'office_id' => $endUserOffice->id,
                'effective_from' => '2026-01-01',
            ],
            ['effective_to' => null],
        );

        $planningReviewer = User::query()->updateOrCreate(
            ['email' => 'planningreviewer@bpms.local'],
            [
                'name' => 'Planning Reviewer',
                'password' => Hash::make('password'),
                'office_id' => $planningOffice->id,
                'auth_status' => AuthStatus::Active,
            ],
        );

        UserRole::query()->updateOrCreate(
            ['user_id' => $planningReviewer->id, 'role_id' => $planningOfficerRole->id, 'effective_from' => '2026-01-01'],
            ['effective_to' => null],
        );

        UserOfficeScope::query()->updateOrCreate(
            [
                'user_id' => $planningReviewer->id,
                'scope_type' => OfficeScopeType::AgencyWide->value,
                'effective_from' => '2026-01-01',
            ],
            ['office_id' => null, 'effective_to' => null],
        );
    }
}

<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domain\Identity\AuthStatus;
use App\Domain\Planning\PlanningPermissions;
use App\Models\Module;
use App\Models\NotificationEventMapping;
use App\Models\NotificationTemplate;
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
                [
                    'name' => $definition['name'],
                    'requires_step_up' => $definition['requires_step_up'] ?? false,
                    'forbidden_for_platform_admin' => $definition['forbidden_for_platform_admin'] ?? false,
                ],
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
                            'assignment_role' => 'budget_officer',
                        ],
                        [
                            'code' => 'return',
                            'from' => 'submitted',
                            'to' => 'returned',
                            'permission' => 'planning.proposal.return',
                            'reason_required' => true,
                            'forbids_same_actor_after' => ['submit'],
                        ],
                        [
                            'code' => 'reject',
                            'from' => 'submitted',
                            'to' => 'rejected',
                            'permission' => 'planning.proposal.reject',
                            'reason_required' => true,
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
                            'reason_required' => true,
                            'forbids_same_actor_after' => ['submit', 'endorse'],
                        ],
                    ],
                ],
            ],
        );

        NumberingScheme::query()->updateOrCreate(
            ['code' => 'planning.indicative_app'],
            [
                'name' => 'Indicative APP Number',
                'format_template' => '{prefix}-{fiscal_year}-{sequence:3}',
                'scope' => 'agency',
                'reset_period' => 'fiscal_year',
                'config' => ['prefix' => 'IAPP'],
                'status' => 'active',
            ],
        );

        WorkflowDefinition::query()->updateOrCreate(
            ['code' => 'planning.indicative_app', 'version' => 1],
            [
                'name' => 'Indicative APP Approval and Lock',
                'status' => 'active',
                'definition' => [
                    'initial_state' => 'draft',
                    'module_code' => 'planning',
                    'transitions' => [
                        [
                            'code' => 'submit',
                            'from' => 'draft',
                            'to' => 'submitted',
                            'permission' => 'planning.app.generate',
                            'assignment_role' => 'budget_officer',
                        ],
                        [
                            'code' => 'submit',
                            'from' => 'returned',
                            'to' => 'submitted',
                            'permission' => 'planning.app.generate',
                            'assignment_role' => 'budget_officer',
                        ],
                        // BRHMC answer B3: Budget / Planning reviews before the HoPE approves.
                        [
                            'code' => 'review',
                            'from' => 'submitted',
                            'to' => 'reviewed',
                            'permission' => 'planning.app.review',
                            'forbids_same_actor_after' => ['submit'],
                            'assignment_role' => 'hope',
                        ],
                        [
                            'code' => 'return',
                            'from' => 'submitted',
                            'to' => 'returned',
                            'permission' => 'planning.app.review',
                            'reason_required' => true,
                            'forbids_same_actor_after' => ['submit'],
                        ],
                        [
                            'code' => 'return',
                            'from' => 'reviewed',
                            'to' => 'returned',
                            'permission' => 'planning.app.approve',
                            'reason_required' => true,
                            'forbids_same_actor_after' => ['submit'],
                        ],
                        [
                            'code' => 'approve',
                            'from' => 'reviewed',
                            'to' => 'approved',
                            'permission' => 'planning.app.approve',
                            'gates' => ['planning.app.epa'],
                            'forbids_same_actor_after' => ['submit'],
                            'assignment_role' => 'bac_secretariat',
                        ],
                        [
                            'code' => 'lock',
                            'from' => 'approved',
                            'to' => 'locked',
                            'permission' => 'planning.app.lock',
                        ],
                    ],
                ],
            ],
        );

        $this->seedNotificationMappings();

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

        // Role bundles follow BRHMC's returned information request (B2a, B3, C2,
        // C4). They are still provisional until the delegation matrix is approved.
        $planningOfficerRole->permissions()->sync(
            Permission::query()->whereIn('code', [
                'planning.budget_call.view',
                'planning.proposal.view',
                'planning.ppmp.view',
                'planning.ppmp.revise',
                'planning.ranking.view',
                'planning.selection.view',
                'planning.app.view',
            ])->pluck('id'),
        );

        $budgetOfficerRole = Role::query()->updateOrCreate(
            ['code' => 'budget_officer'],
            ['name' => 'Budget Officer', 'is_platform_admin' => false, 'status' => 'active'],
        );

        $budgetOfficerRole->permissions()->sync(
            Permission::query()->whereIn('code', [
                'planning.budget_call.view',
                'planning.budget_call.create',
                'planning.budget_call.open',
                'planning.budget_call.close',
                'planning.proposal.view',
                'planning.proposal.review',
                'planning.proposal.approve',
                'planning.proposal.return',
                'planning.proposal.reject',
                'planning.ppmp.view',
                'planning.bp202.generate',
                'planning.ranking.view',
                'planning.selection.view',
                'planning.app.view',
                'planning.app.review',
                'planning.dbm_package.prepare',
                'planning.dbm_package.record_submission',
                'document.version.upload',
            ])->pluck('id'),
        );

        $hopeRole = Role::query()->updateOrCreate(
            ['code' => 'hope'],
            ['name' => 'Head of Procuring Entity', 'is_platform_admin' => false, 'status' => 'active'],
        );

        $hopeRole->permissions()->sync(
            Permission::query()->whereIn('code', [
                'planning.budget_call.view',
                'planning.ppmp.view',
                'planning.ranking.view',
                'planning.ranking.create',
                'planning.ranking.record',
                'planning.ranking.complete',
                'planning.selection.view',
                'planning.selection.record',
                'planning.app.view',
                'planning.app.approve',
            ])->pluck('id'),
        );

        $bacSecretariatRole = Role::query()->updateOrCreate(
            ['code' => 'bac_secretariat'],
            ['name' => 'BAC Secretariat', 'is_platform_admin' => false, 'status' => 'active'],
        );

        $bacSecretariatRole->permissions()->sync(
            Permission::query()->whereIn('code', [
                'planning.budget_call.view',
                'planning.ppmp.view',
                'planning.ppmp.consolidate',
                'planning.ranking.view',
                'planning.selection.view',
                'planning.app.view',
                'planning.app.generate',
                'planning.app.lock',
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
                'planning.ppmp.view',
                'planning.ppmp.prepare_own',
                'planning.ppmp.revise',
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

        $this->seedAgencyWideUser('hope@bpms.local', 'Head of Procuring Entity', $rootOffice->id, $hopeRole);
        $this->seedAgencyWideUser('bacsec@bpms.local', 'BAC Secretariat', $rootOffice->id, $bacSecretariatRole);
        $this->seedAgencyWideUser('budgetofficer@bpms.local', 'Budget Officer', $rootOffice->id, $budgetOfficerRole);
    }

    private function seedAgencyWideUser(string $email, string $name, int $officeId, Role $role): void
    {
        $user = User::query()->updateOrCreate(
            ['email' => $email],
            [
                'name' => $name,
                'password' => Hash::make('password'),
                'office_id' => $officeId,
                'auth_status' => AuthStatus::Active,
            ],
        );

        UserRole::query()->updateOrCreate(
            ['user_id' => $user->id, 'role_id' => $role->id, 'effective_from' => '2026-01-01'],
            ['effective_to' => null],
        );

        UserOfficeScope::query()->updateOrCreate(
            [
                'user_id' => $user->id,
                'scope_type' => OfficeScopeType::AgencyWide->value,
                'effective_from' => '2026-01-01',
            ],
            ['office_id' => null, 'effective_to' => null],
        );
    }

    private function seedNotificationMappings(): void
    {
        $mappings = [
            [
                'event_type' => 'planning.ranking.completed',
                'name' => 'Project Ranking Completed',
                'subject' => 'Ranked projects ready for selection',
                'body' => '{{actor_name}} completed the project ranking ({{project_count}} projects). The ranked list is ready for HoPE selection.',
                'recipient_rule' => 'role:hope',
            ],
            [
                'event_type' => 'workflow.planning.indicative_app.submit',
                'name' => 'Indicative APP Submitted',
                'subject' => 'Indicative APP submitted for review',
                'body' => '{{actor_name}} submitted the Indicative APP for budget review.',
                'recipient_rule' => 'role:budget_officer',
            ],
            [
                'event_type' => 'workflow.planning.indicative_app.review',
                'name' => 'Indicative APP Reviewed',
                'subject' => 'Indicative APP ready for approval',
                'body' => '{{actor_name}} reviewed the Indicative APP. It is ready for HoPE approval.',
                'recipient_rule' => 'role:hope',
            ],
            [
                'event_type' => 'workflow.planning.indicative_app.return',
                'name' => 'Indicative APP Returned',
                'subject' => 'Indicative APP returned',
                'body' => '{{actor_name}} returned the Indicative APP for correction.',
                'recipient_rule' => 'role:bac_secretariat',
            ],
            [
                'event_type' => 'workflow.planning.indicative_app.approve',
                'name' => 'Indicative APP Approved',
                'subject' => 'Indicative APP approved and ready to lock',
                'body' => '{{actor_name}} approved the Indicative APP. It can now be locked.',
                'recipient_rule' => 'role:bac_secretariat',
            ],
        ];

        foreach ($mappings as $mapping) {
            $template = NotificationTemplate::query()->updateOrCreate(
                ['code' => $mapping['event_type']],
                [
                    'name' => $mapping['name'],
                    'subject_template' => $mapping['subject'],
                    'body_template' => $mapping['body'],
                    'status' => 'active',
                ],
            );

            NotificationEventMapping::query()->updateOrCreate(
                ['event_type' => $mapping['event_type']],
                [
                    'notification_template_id' => $template->id,
                    'channels' => ['in_app'],
                    'recipient_rule' => $mapping['recipient_rule'],
                    'enabled' => true,
                ],
            );
        }
    }
}

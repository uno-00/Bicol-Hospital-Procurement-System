<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\WorkflowDefinition;
use Illuminate\Database\Seeder;

final class WorkflowFoundationSeeder extends Seeder
{
    public function run(): void
    {
        foreach ([
            ['code' => 'workflow.probe.create', 'name' => 'Create platform workflow probe records'],
            ['code' => 'workflow.probe.view', 'name' => 'View platform workflow probe records'],
            ['code' => 'workflow.probe.submit', 'name' => 'Submit platform workflow probe records'],
            ['code' => 'workflow.probe.approve', 'name' => 'Approve platform workflow probe records'],
            ['code' => 'workflow.probe.reject', 'name' => 'Reject platform workflow probe records'],
        ] as $permission) {
            Permission::query()->updateOrCreate(
                ['code' => $permission['code']],
                ['name' => $permission['name']],
            );
        }

        WorkflowDefinition::query()->updateOrCreate(
            ['code' => 'platform.probe', 'version' => 1],
            [
                'name' => 'Platform Workflow Probe',
                'status' => 'active',
                'definition' => [
                    'initial_state' => 'draft',
                    'transitions' => [
                        [
                            'code' => 'submit',
                            'from' => 'draft',
                            'to' => 'submitted',
                            'permission' => 'workflow.probe.submit',
                            'gates' => ['platform.probe.allow'],
                            'assignment_role' => 'platform_reviewer',
                        ],
                        [
                            'code' => 'submit_blocked',
                            'from' => 'draft',
                            'to' => 'submitted',
                            'permission' => 'workflow.probe.submit',
                            'gates' => ['platform.probe.block'],
                        ],
                        [
                            'code' => 'approve',
                            'from' => 'submitted',
                            'to' => 'approved',
                            'permission' => 'workflow.probe.approve',
                            'gates' => ['platform.probe.override_required'],
                            'forbids_same_actor_after' => ['submit'],
                        ],
                        [
                            'code' => 'reject',
                            'from' => 'submitted',
                            'to' => 'rejected',
                            'permission' => 'workflow.probe.reject',
                            'gates' => ['platform.probe.allow'],
                            'forbids_same_actor_after' => ['submit'],
                        ],
                    ],
                ],
            ],
        );

        $platformRole = \App\Models\Role::query()->where('code', 'platform_administrator')->first();

        if ($platformRole !== null) {
            $platformRole->permissions()->syncWithoutDetaching(
                Permission::query()->whereIn('code', [
                    'workflow.probe.create',
                    'workflow.probe.view',
                    'workflow.probe.submit',
                    'workflow.probe.approve',
                    'workflow.probe.reject',
                    'workflow.gate.override',
                ])->pluck('id'),
            );
        }
    }
}

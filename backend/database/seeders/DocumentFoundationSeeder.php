<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use App\Models\WorkflowDefinition;
use Illuminate\Database\Seeder;

final class DocumentFoundationSeeder extends Seeder
{
    public function run(): void
    {
        foreach ([
            ['code' => 'document.probe.create', 'name' => 'Create platform document probe records'],
            ['code' => 'document.probe.view', 'name' => 'View platform document probe records'],
        ] as $permission) {
            Permission::query()->updateOrCreate(
                ['code' => $permission['code']],
                ['name' => $permission['name']],
            );
        }

        WorkflowDefinition::query()->updateOrCreate(
            ['code' => 'platform.document', 'version' => 1],
            [
                'name' => 'Platform Document Probe',
                'status' => 'active',
                'definition' => [
                    'initial_state' => 'draft',
                    'transitions' => [
                        [
                            'code' => 'submit',
                            'from' => 'draft',
                            'to' => 'pending_approval',
                            'permission' => 'document.version.upload',
                            'gates' => ['platform.probe.allow'],
                        ],
                        [
                            'code' => 'submit_revision',
                            'from' => 'approved',
                            'to' => 'pending_approval',
                            'permission' => 'document.version.upload',
                            'gates' => ['platform.probe.allow'],
                        ],
                        [
                            'code' => 'approve',
                            'from' => 'pending_approval',
                            'to' => 'approved',
                            'permission' => 'document.version.approve',
                            'gates' => ['platform.probe.allow'],
                        ],
                        [
                            'code' => 'reject',
                            'from' => 'pending_approval',
                            'to' => 'rejected',
                            'permission' => 'document.version.approve',
                            'gates' => ['platform.probe.allow'],
                        ],
                    ],
                ],
            ],
        );

        $platformRole = Role::query()->where('code', 'platform_administrator')->first();

        if ($platformRole !== null) {
            $platformRole->permissions()->syncWithoutDetaching(
                Permission::query()->whereIn('code', [
                    'document.probe.create',
                    'document.probe.view',
                    'document.artifact.view',
                    'document.version.upload',
                    'document.version.download',
                    'document.version.approve',
                    'document.version.supersede',
                    'document.access_log.view',
                    'document.quarantine.view',
                ])->pluck('id'),
            );
        }
    }
}

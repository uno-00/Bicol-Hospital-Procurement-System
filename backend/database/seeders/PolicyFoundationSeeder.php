<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domain\Policy\PolicyVersionStatus;
use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use App\Models\NumberingScheme;
use App\Models\Permission;
use App\Models\ReferenceList;
use App\Models\Role;
use App\Models\WorkingCalendar;
use Illuminate\Database\Seeder;

final class PolicyFoundationSeeder extends Seeder
{
    public function run(): void
    {
        NumberingScheme::query()->updateOrCreate(
            ['code' => 'platform.probe'],
            [
                'name' => 'Platform Probe Number',
                'format_template' => '{prefix}-{fiscal_year}-{sequence:6}',
                'scope' => 'agency',
                'reset_period' => 'fiscal_year',
                'config' => ['prefix' => 'PROBE'],
                'status' => 'active',
            ],
        );

        WorkingCalendar::query()->updateOrCreate(
            ['code' => 'brhmc.default'],
            [
                'name' => 'BRHMC Default Calendar',
                'status' => 'active',
            ],
        );

        LegalPolicy::query()->updateOrCreate(
            ['code' => 'platform.reference'],
            [
                'title' => 'Platform Reference Policy Shell',
                'status' => 'active',
            ],
        );

        $policy = LegalPolicy::query()->where('code', 'platform.reference')->firstOrFail();

        LegalPolicyVersion::query()->updateOrCreate(
            [
                'legal_policy_id' => $policy->id,
                'version_number' => 1,
            ],
            [
                'legal_source' => 'Pending BRHMC validation',
                'section_reference' => null,
                'status' => PolicyVersionStatus::Draft,
            ],
        );

        ReferenceList::query()->updateOrCreate(
            ['code' => 'platform.sample'],
            [
                'name' => 'Platform Sample Reference List',
                'status' => 'active',
            ],
        );

        $platformRole = Role::query()->where('code', 'platform_administrator')->first();

        if ($platformRole !== null) {
            $platformRole->permissions()->syncWithoutDetaching(
                Permission::query()->whereIn('code', [
                    'policy.policy.view',
                    'policy.policy.manage',
                    'policy.version.activate',
                    'policy.rule.manage',
                    'policy.numbering.manage',
                    'policy.calendar.manage',
                    'policy.reference.manage',
                ])->pluck('id'),
            );
        }
    }
}

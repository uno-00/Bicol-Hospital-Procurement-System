<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domain\Identity\AuthStatus;
use App\Domain\Identity\OfficeScopeType;
use App\Models\Office;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * The BRHMC office structure and staff accounts shown on the sign-in page.
 * Generated from frontend/src/mock/people.ts so both sides use the same
 * people, offices and roles. Every name is fictional; the real structure is
 * still to be provided by BRHMC (decision register, open item 10).
 * Development password for every account: "password".
 */
final class DirectorySeeder extends Seeder
{
    /** @var list<array{code: string, name: string, type: string, parent: ?string}> */
    private const OFFICES = [
        ['code' => 'BRHMC', 'name' => 'Bicol Regional Hospital and Medical Center', 'type' => 'agency', 'parent' => null],
        ['code' => 'OMCC', 'name' => 'Office of the Medical Center Chief', 'type' => 'office', 'parent' => 'BRHMC'],
        ['code' => 'PLAN', 'name' => 'Planning Unit', 'type' => 'unit', 'parent' => 'OMCC'],
        ['code' => 'BACSEC', 'name' => 'BAC Secretariat', 'type' => 'unit', 'parent' => 'OMCC'],
        ['code' => 'BAC', 'name' => 'Bids and Awards Committee', 'type' => 'committee', 'parent' => 'OMCC'],
        ['code' => 'LEGAL', 'name' => 'Legal Unit', 'type' => 'unit', 'parent' => 'OMCC'],
        ['code' => 'MS', 'name' => 'Medical Service', 'type' => 'service', 'parent' => 'BRHMC'],
        ['code' => 'PATH', 'name' => 'Department of Pathology and Laboratory Medicine', 'type' => 'department', 'parent' => 'MS'],
        ['code' => 'RAD', 'name' => 'Department of Radiology', 'type' => 'department', 'parent' => 'MS'],
        ['code' => 'SURG', 'name' => 'Department of Surgery', 'type' => 'department', 'parent' => 'MS'],
        ['code' => 'IM', 'name' => 'Department of Internal Medicine', 'type' => 'department', 'parent' => 'MS'],
        ['code' => 'PHARM', 'name' => 'Pharmacy Section', 'type' => 'section', 'parent' => 'MS'],
        ['code' => 'NS', 'name' => 'Nursing Service', 'type' => 'service', 'parent' => 'BRHMC'],
        ['code' => 'HOPSS', 'name' => 'Hospital Operations and Patient Support Service', 'type' => 'service', 'parent' => 'BRHMC'],
        ['code' => 'PROC', 'name' => 'Procurement Unit', 'type' => 'unit', 'parent' => 'HOPSS'],
        ['code' => 'SUPPLY', 'name' => 'Supply and Property Management Unit', 'type' => 'unit', 'parent' => 'HOPSS'],
        ['code' => 'EFMS', 'name' => 'Engineering and Facilities Management Section', 'type' => 'section', 'parent' => 'HOPSS'],
        ['code' => 'ITS', 'name' => 'Information Technology Section', 'type' => 'section', 'parent' => 'HOPSS'],
        ['code' => 'FS', 'name' => 'Finance Service', 'type' => 'service', 'parent' => 'BRHMC'],
        ['code' => 'BUDGET', 'name' => 'Budget Section', 'type' => 'section', 'parent' => 'FS'],
        ['code' => 'ACCTG', 'name' => 'Accounting Section', 'type' => 'section', 'parent' => 'FS'],
        ['code' => 'COA', 'name' => 'COA Audit Team (Resident)', 'type' => 'office', 'parent' => 'BRHMC'],
    ];

    /** @var list<array{email: string, name: string, title: string, office: string, roles: list<string>, scope: string}> */
    private const USERS = [
        ['email' => 'v.lim@bpms.local', 'name' => 'Dr. Victoria Lim', 'title' => 'Medical Center Chief', 'office' => 'OMCC', 'roles' => ['hope'], 'scope' => 'agency_wide'],
        ['email' => 'a.villanueva@bpms.local', 'name' => 'Dr. Andrea Villanueva', 'title' => 'Pathologist II', 'office' => 'PATH', 'roles' => ['end_user'], 'scope' => 'own_office'],
        ['email' => 'j.morales@bpms.local', 'name' => 'Dr. Joel Morales', 'title' => 'Radiologist III', 'office' => 'RAD', 'roles' => ['end_user'], 'scope' => 'own_office'],
        ['email' => 'g.umali@bpms.local', 'name' => 'Grace Umali, RN', 'title' => 'Nurse Supervisor IV', 'office' => 'NS', 'roles' => ['end_user'], 'scope' => 'own_office'],
        ['email' => 'r.castillo@bpms.local', 'name' => 'Dr. Ramon Castillo', 'title' => 'Chief of Medical Professional Staff', 'office' => 'MS', 'roles' => ['division_head'], 'scope' => 'own_and_descendants'],
        ['email' => 'l.banez@bpms.local', 'name' => 'Leonora Bañez, RN', 'title' => 'Chief Nurse', 'office' => 'NS', 'roles' => ['division_head'], 'scope' => 'own_and_descendants'],
        ['email' => 'l.mercado@bpms.local', 'name' => 'Liza Mercado', 'title' => 'Planning Officer III', 'office' => 'PLAN', 'roles' => ['planning_officer'], 'scope' => 'agency_wide'],
        ['email' => 'j.ramos@bpms.local', 'name' => 'Joselito Ramos', 'title' => 'Budget Officer IV', 'office' => 'BUDGET', 'roles' => ['budget_officer'], 'scope' => 'agency_wide'],
        ['email' => 'c.deguzman@bpms.local', 'name' => 'Carmela De Guzman', 'title' => 'Head, BAC Secretariat', 'office' => 'BACSEC', 'roles' => ['bac_secretariat'], 'scope' => 'agency_wide'],
        ['email' => 'e.bautista@bpms.local', 'name' => 'Dr. Eduardo Bautista', 'title' => 'BAC Chairperson', 'office' => 'BAC', 'roles' => ['bac_chair'], 'scope' => 'agency_wide'],
        ['email' => 'p.navarro@bpms.local', 'name' => 'Engr. Patricia Navarro', 'title' => 'BAC Vice-Chairperson', 'office' => 'BAC', 'roles' => ['bac_member'], 'scope' => 'agency_wide'],
        ['email' => 'm.reyes@bpms.local', 'name' => 'Mark Anthony Reyes', 'title' => 'Biomedical Engineer II (TWG)', 'office' => 'EFMS', 'roles' => ['twg_evaluator'], 'scope' => 'assigned'],
        ['email' => 'r.salvador@bpms.local', 'name' => 'Rhea Salvador', 'title' => 'Procurement Officer', 'office' => 'PROC', 'roles' => ['procurement_officer'], 'scope' => 'agency_wide'],
        ['email' => 'b.cruz@bpms.local', 'name' => 'Atty. Benjamin Cruz', 'title' => 'Attorney III', 'office' => 'LEGAL', 'roles' => ['legal_officer'], 'scope' => 'agency_wide'],
        ['email' => 't.aquino@bpms.local', 'name' => 'Teresita Aquino, CPA', 'title' => 'Accountant III', 'office' => 'ACCTG', 'roles' => ['accountant'], 'scope' => 'agency_wide'],
        ['email' => 'r.mendoza@bpms.local', 'name' => 'Rolando Mendoza', 'title' => 'Supply Officer III (Inspection)', 'office' => 'SUPPLY', 'roles' => ['inspection_officer'], 'scope' => 'assigned'],
        ['email' => 'g.tan@bpms.local', 'name' => 'Gloria Tan', 'title' => 'State Auditor III (COA)', 'office' => 'COA', 'roles' => ['auditor'], 'scope' => 'agency_wide'],
        ['email' => 'n.villareal@bpms.local', 'name' => 'Nestor Villareal', 'title' => 'Observer (Civil Society Organization)', 'office' => 'BAC', 'roles' => ['observer'], 'scope' => 'assigned'],
        ['email' => 'k.dizon@bpms.local', 'name' => 'Kevin Dizon', 'title' => 'Information Systems Analyst III (System Administrator)', 'office' => 'ITS', 'roles' => ['system_admin'], 'scope' => 'agency_wide'],
        ['email' => 'c.solano@bpms.local', 'name' => 'Ma. Cristina Solano', 'title' => 'Super Administrator', 'office' => 'ITS', 'roles' => ['super_admin'], 'scope' => 'agency_wide'],
    ];

    public function run(): void
    {
        $offices = [];

        foreach (self::OFFICES as $office) {
            $offices[$office['code']] = Office::query()->updateOrCreate(
                ['code' => $office['code']],
                [
                    'name' => $office['name'],
                    'type' => $office['type'],
                    'parent_id' => $office['parent'] === null ? null : $offices[$office['parent']]->id,
                    'status' => 'active',
                ],
            );
        }

        $roles = Role::query()->get()->keyBy('code');

        foreach (self::USERS as $entry) {
            $user = User::query()->updateOrCreate(
                ['email' => $entry['email']],
                [
                    'name' => $entry['name'],
                    'password' => Hash::make('password'),
                    'office_id' => $offices[$entry['office']]->id,
                    'auth_status' => AuthStatus::Active,
                ],
            );

            foreach ($entry['roles'] as $roleCode) {
                $role = $roles->get(in_array($roleCode, ['system_admin', 'super_admin'], true) ? 'platform_administrator' : $roleCode);

                if ($role === null) {
                    continue;
                }

                UserRole::query()->updateOrCreate(
                    ['user_id' => $user->id, 'role_id' => $role->id, 'effective_from' => '2026-01-01'],
                    ['effective_to' => null],
                );
            }

            $scope = match ($entry['scope']) {
                'agency_wide' => OfficeScopeType::AgencyWide,
                'own_and_descendants' => OfficeScopeType::OwnAndDescendants,
                default => OfficeScopeType::OwnOffice,
            };

            UserOfficeScope::query()->updateOrCreate(
                ['user_id' => $user->id, 'scope_type' => $scope->value, 'effective_from' => '2026-01-01'],
                ['office_id' => $scope === OfficeScopeType::AgencyWide ? null : $user->office_id, 'effective_to' => null],
            );
        }
    }
}

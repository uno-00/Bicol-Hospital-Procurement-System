<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use App\Models\LegalRule;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserRole;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Loads stand-ins for the rules BRHMC has not decided yet (docs/brhmc/QUESTIONS-TO-FINISH.md),
 * after bpms:load-irr-rules has loaded the rules the IRR fixes (modes, quorum, video, EPA,
 * performance security, variations, protest periods and the checklists),
 * so a local test database can get past the steps those rules block. Every value is
 * labelled as test configuration and is NOT BRHMC policy. The command refuses to run
 * outside a local environment or against a database whose name does not end in
 * "_test" or "_e2e", so it cannot reach a real database by mistake.
 */
final class LoadTestRulesCommand extends Command
{
    protected $signature = 'bpms:load-test-rules';

    protected $description = 'Load labelled test stand-ins for undecided BRHMC rules (local test databases only).';

    private const SOURCE = 'Local test configuration (not BRHMC policy)';

    public function handle(): int
    {
        $database = (string) DB::connection()->getDatabaseName();

        if (! app()->environment(['local', 'testing']) || ! preg_match('/_(test|e2e)$/', $database)) {
            $this->error("Refused: test rules load only in a local environment into a database ending in _test or _e2e (this is '{$database}', environment '".app()->environment()."').");

            return self::FAILURE;
        }

        $activator = User::query()->where('email', 'l.mercado@bpms.local')->first();

        if ($activator === null) {
            $this->error('Run the seeders first (php artisan migrate:fresh --seed).');

            return self::FAILURE;
        }

        DB::transaction(function () use ($activator): void {
            $this->policy($activator, 'planning.ranking_method', []);
            $this->policy($activator, 'bidding.evaluation_method', ['description' => self::SOURCE]);
            $this->policy($activator, 'contract.signature_ladder', ['steps' => ['supplier', 'hope']]);
            $this->policy($activator, 'contract.performance_rating', ['criteria' => ['quality', 'timeliness', 'compliance'], 'scale_max' => 5]);


            // The HoPE may override a gate with a reason, so blocked steps can still be walked through.
            $role = Role::query()->firstOrCreate(['code' => 'test_gate_override'], ['name' => 'Gate override (local test)', 'is_platform_admin' => false, 'status' => 'active']);
            $role->permissions()->syncWithoutDetaching(Permission::query()->where('code', 'workflow.gate.override')->pluck('id'));
            $hope = User::query()->where('email', 'v.lim@bpms.local')->value('id');

            if ($hope !== null) {
                UserRole::query()->firstOrCreate(['user_id' => $hope, 'role_id' => $role->id, 'effective_from' => '2026-01-01'], ['effective_to' => null]);
            }
        });

        $this->info('Test rules loaded into '.$database.'. They are stand-ins, labelled "test entry", not BRHMC policy.');

        return self::SUCCESS;
    }

    /** @param array<string, mixed> $rules */
    private function policy(User $activator, string $code, array $rules): void
    {
        $policy = LegalPolicy::query()->firstOrCreate(['code' => $code], ['title' => $code.' (local test configuration)', 'status' => 'active']);

        if (LegalPolicyVersion::query()->where('legal_policy_id', $policy->id)->where('status', 'active')->exists()) {
            $this->line("  policy {$code}: already active, left as is");

            return;
        }

        $version = LegalPolicyVersion::query()->create([
            'legal_policy_id' => $policy->id,
            'version_number' => (int) LegalPolicyVersion::query()->where('legal_policy_id', $policy->id)->max('version_number') + 1,
            'legal_source' => self::SOURCE,
            'effective_from' => '2026-01-01',
            'status' => 'active',
            'activated_by' => $activator->id,
            'activated_at' => now(),
            'record_version' => 1,
        ]);

        foreach ($rules as $parameter => $value) {
            LegalRule::query()->create(['legal_policy_version_id' => $version->id, 'parameter' => $parameter, 'value' => $value]);
        }

        $this->line("  policy {$code}");
    }
}

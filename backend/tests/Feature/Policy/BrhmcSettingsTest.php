<?php

declare(strict_types=1);

namespace Tests\Feature\Policy;

use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Models\AuditEvent;
use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\Identity\VerifiedStepUpAuthProvider;
use Tests\TestCase;

/** Administration → BRHMC settings: only the choices the law leaves to BRHMC, versioned and audited. */
final class BrhmcSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_settings_are_versioned_validated_and_never_cover_irr_rules(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->app->instance(StepUpAuthProvider::class, new VerifiedStepUpAuthProvider);
        $admin = User::query()->where('email', 'k.dizon@bpms.local')->firstOrFail();
        $this->actingAs($admin, 'internal');

        $put = fn (string $code, array $value, string $basis = 'Office Order 2026-060 (test)') => $this->putJson("/api/v1/admin/settings/{$code}", ['value' => $value, 'basis' => $basis, 'effective_from' => '2026-02-01']);

        $put('contract.performance_security_forms', ['forms' => ['cash', 'bank']])->assertOk();
        $put('contract.performance_security_forms', ['forms' => ['declaration']])->assertUnprocessable()->assertJsonPath('error.code', 'SETTING_INVALID');
        $put('contract.signature_ladder', ['steps' => ['hope', 'hope', 'supplier']])->assertUnprocessable()->assertJsonPath('error.code', 'SETTING_INVALID');
        $put('contract.signature_ladder', ['steps' => ['supplier', 'end_user_head', 'hope']])->assertOk();
        $put('contract.performance_rating', ['criteria' => ['Quality', 'Timeliness'], 'scale_max' => 2])->assertUnprocessable();
        $put('platform.signature_method', ['method' => 'wet'])->assertOk();
        $put('planning.early_procurement', ['enabled' => true])->assertUnprocessable()->assertJsonPath('error.code', 'SETTING_UNKNOWN');
        // A rule the IRR fixes is not a setting.
        $put('contract.performance_security', ['rates' => []])->assertUnprocessable()->assertJsonPath('error.code', 'SETTING_UNKNOWN');
        $put('platform.signature_method', ['method' => 'wet'], '')->assertUnprocessable();

        // A second change supersedes the first; nothing is overwritten.
        $put('contract.performance_security_forms', ['forms' => ['cash', 'bank', 'surety']])->assertOk();
        $policy = LegalPolicy::query()->where('code', 'contract.performance_security_forms')->sole();
        $this->assertSame(2, LegalPolicyVersion::query()->where('legal_policy_id', $policy->id)->count());
        $this->assertSame(1, LegalPolicyVersion::query()->where('legal_policy_id', $policy->id)->where('status', 'active')->count());
        $this->assertTrue(AuditEvent::query()->where('action', 'policy.setting.changed')->exists());

        // Everyone reads them; only the policy administrator changes them.
        $this->actingAs(User::query()->where('email', 'j.morales@bpms.local')->firstOrFail(), 'internal');
        $settings = collect($this->getJson('/api/v1/settings')->assertOk()->json('data'))->keyBy('code');
        $this->assertSame(['cash', 'bank', 'surety'], $settings['contract.performance_security_forms']['value']['forms']);
        $this->assertCount(4, $settings);
        $this->assertSame('BRHMC decision: Office Order 2026-060 (test)', $settings['platform.signature_method']['source']);
        $put('platform.signature_method', ['method' => 'electronic'])->assertForbidden();
    }
}

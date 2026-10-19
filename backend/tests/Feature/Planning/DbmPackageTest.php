<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use App\Models\AuditEvent;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class DbmPackageTest extends PlanningTestCase
{
    #[Test]
    public function package_requires_a_locked_indicative_app(): void
    {
        $context = $this->prepareSelectedProjects();
        $app = $this->generateIndicativeApp($context['call_id'])->assertCreated();

        $this->actingAs($this->bacSecretariat, 'internal');

        $this->postJson('/api/v1/planning/indicative-app/'.$app->json('data.id').'/dbm-package')
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'APP_NOT_LOCKED');
    }

    #[Test]
    public function package_fingerprints_its_components_and_never_claims_submission(): void
    {
        $context = $this->prepareLockedApp();

        $this->actingAs($this->bacSecretariat, 'internal');

        $package = $this->postJson('/api/v1/planning/indicative-app/'.$context['app_id'].'/dbm-package')
            ->assertCreated()
            ->assertJsonPath('data.status', 'prepared')
            ->assertJsonPath('data.submitted_to_dbm_by_system', false)
            ->assertJsonPath('data.external_submission', null)
            ->assertJsonPath('data.manifest.integration', 'none')
            ->assertJsonPath('data.manifest.format_confirmed', false)
            ->assertJsonPath('data.manifest.components.indicative_app.id', $context['app_id']);

        $this->assertSame(64, strlen((string) $package->json('data.manifest.components.indicative_ppmp.content_hash')));
        $this->assertSame(64, strlen((string) $package->json('data.manifest.components.bp202_wfp.content_hash')));

        $this->postJson('/api/v1/planning/indicative-app/'.$context['app_id'].'/dbm-package')
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'DBM_PACKAGE_EXISTS');
    }

    #[Test]
    public function external_reference_is_recorded_once_and_marked_as_unconfirmed_by_integration(): void
    {
        $context = $this->prepareLockedApp();

        $this->actingAs($this->bacSecretariat, 'internal');
        $package = $this->postJson('/api/v1/planning/indicative-app/'.$context['app_id'].'/dbm-package')->assertCreated();
        $packageId = $package->json('data.id');
        $url = '/api/v1/planning/dbm-packages/'.$packageId.'/external-submission';

        $this->postJson($url, [
            'external_reference' => 'DBM-REF-001',
            'submitted_on' => now()->addDays(3)->format('Y-m-d'),
        ], ['If-Match' => '"1"'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'DBM_SUBMISSION_DATE_INVALID');

        $this->postJson($url, [
            'external_reference' => 'DBM-REF-001',
            'submitted_on' => now()->format('Y-m-d'),
            'remarks' => 'Hand-delivered to DBM regional office.',
        ], ['If-Match' => '"1"'])
            ->assertOk()
            ->assertJsonPath('data.status', 'external_submission_recorded')
            ->assertJsonPath('data.external_submission.reference', 'DBM-REF-001')
            ->assertJsonPath('data.external_submission.confirmed_by_integration', false)
            ->assertJsonPath('data.submitted_to_dbm_by_system', false);

        $this->postJson($url, [
            'external_reference' => 'DBM-REF-002',
            'submitted_on' => now()->format('Y-m-d'),
        ], ['If-Match' => '"2"'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'DBM_SUBMISSION_ALREADY_RECORDED');

        $this->assertTrue(AuditEvent::query()
            ->where('action', 'planning.dbm_package.external_submission_recorded')
            ->where('entity_id', $packageId)
            ->exists());
    }

    #[Test]
    public function only_users_with_the_permission_may_prepare_the_package(): void
    {
        $context = $this->prepareLockedApp();

        $this->actingAs($this->hope, 'internal');

        $this->postJson('/api/v1/planning/indicative-app/'.$context['app_id'].'/dbm-package')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PERMISSION_DENIED');
    }
}

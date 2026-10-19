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

        $this->prepareDbmPackage($app->json('data.id'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'APP_NOT_LOCKED');
    }

    #[Test]
    public function budget_officer_prepares_a_package_that_fingerprints_its_components(): void
    {
        $context = $this->prepareLockedApp();

        $package = $this->prepareDbmPackage($context['app_id'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'prepared')
            ->assertJsonPath('data.submitted_to_dbm_by_system', false)
            ->assertJsonPath('data.external_submission', null)
            ->assertJsonPath('data.manifest.integration', 'none')
            ->assertJsonPath('data.manifest.format_confirmed', false)
            ->assertJsonPath('data.manifest.components.indicative_app.id', $context['app_id']);

        $this->assertSame(64, strlen((string) $package->json('data.manifest.components.indicative_ppmp.content_hash')));
        $this->assertSame(64, strlen((string) $package->json('data.manifest.components.bp202_wfp.content_hash')));

        $this->prepareDbmPackage($context['app_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'DBM_PACKAGE_EXISTS');
    }

    #[Test]
    public function submission_is_recorded_once_with_evidence_and_never_as_confirmed_by_integration(): void
    {
        $context = $this->prepareLockedApp();
        $packageId = $this->prepareDbmPackage($context['app_id'])->assertCreated()->json('data.id');

        $this->recordDbmSubmission($packageId, 1, withEvidence: false)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('evidence', 'error.field_errors');

        $this->recordDbmSubmission($packageId, 1, ['submitted_on' => now()->addDays(3)->format('Y-m-d')])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'DBM_SUBMISSION_DATE_INVALID');

        $this->recordDbmSubmission($packageId, 1, ['remarks' => 'Hand-delivered to DBM regional office.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'external_submission_recorded')
            ->assertJsonPath('data.external_submission.reference', 'DBM-REF-001')
            ->assertJsonPath('data.external_submission.evidence.latest_version.original_filename', 'dbm-acknowledgement.pdf')
            ->assertJsonPath('data.external_submission.confirmed_by_integration', false)
            ->assertJsonPath('data.submitted_to_dbm_by_system', false);

        $this->recordDbmSubmission($packageId, 2, ['external_reference' => 'DBM-REF-002'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'DBM_SUBMISSION_ALREADY_RECORDED');

        $this->assertTrue(AuditEvent::query()
            ->where('action', 'planning.dbm_package.external_submission_recorded')
            ->where('entity_id', $packageId)
            ->exists());
    }

    #[Test]
    public function bac_secretariat_and_hope_no_longer_prepare_the_package(): void
    {
        $context = $this->prepareLockedApp();

        foreach ([$this->bacSecretariat, $this->hope] as $user) {
            $this->actingAs($user, 'internal');

            $this->postJson('/api/v1/planning/indicative-app/'.$context['app_id'].'/dbm-package')
                ->assertForbidden()
                ->assertJsonPath('error.code', 'PERMISSION_DENIED');
        }
    }
}

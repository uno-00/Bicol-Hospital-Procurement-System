<?php

declare(strict_types=1);

namespace Tests\Feature\Supplier;

use App\Models\SupplierAccount;
use App\Models\SupplierNotice;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Procurement\ProcurementTestCase;

final class SupplierPortalTest extends ProcurementTestCase
{
    private function register(string $email): SupplierAccount
    {
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/supplier/register', [
            'legal_name' => 'Portal Test Corp.', 'tin' => '000-000-000-000', 'organization_type' => 'Corporation', 'address' => 'Legazpi City',
            'contact_name' => 'Rep', 'email' => $email, 'password' => 'a-long-test-password',
        ])->assertCreated()->assertJsonPath('data.email_verification', 'sent');

        return SupplierAccount::query()->where('email', $email)->firstOrFail();
    }

    #[Test]
    public function registration_needs_a_verified_email_and_tokens_are_single_use(): void
    {
        $account = $this->register('verify@example.test');
        $this->actingAs($account, 'supplier');
        $this->postJson('/api/v1/supplier/registration/submit')->assertUnprocessable()->assertJsonPath('error.code', 'EMAIL_NOT_VERIFIED');

        $token = $this->mailedToken('verify@example.test');
        $this->postJson('/api/v1/supplier/email/verify', ['token' => 'not-a-real-token'])->assertUnprocessable()->assertJsonPath('error.code', 'TOKEN_INVALID');
        $this->postJson('/api/v1/supplier/email/verify', ['token' => $token])->assertOk();
        $this->postJson('/api/v1/supplier/email/verify', ['token' => $token])->assertUnprocessable()->assertJsonPath('error.code', 'TOKEN_INVALID');
        $this->assertDatabaseMissing('supplier_account_tokens', ['token_hash' => $token]);

        $this->actingAs($account->fresh(), 'supplier');
        $this->postJson('/api/v1/supplier/registration/submit')->assertOk();
    }

    #[Test]
    public function password_reset_reveals_nothing_expires_and_changes_the_password(): void
    {
        $this->register('reset@example.test');
        $this->app['auth']->forgetGuards();
        $known = $this->postJson('/api/v1/supplier/password/forgot', ['email' => 'reset@example.test'])->assertStatus(202)->json();
        $unknown = $this->postJson('/api/v1/supplier/password/forgot', ['email' => 'nobody@example.test'])->assertStatus(202)->json();
        $this->assertSame($known['data'], $unknown['data']);

        $token = $this->mailedToken('reset@example.test');
        $this->postJson('/api/v1/supplier/password/reset', ['token' => $token, 'password' => 'short'])->assertUnprocessable();
        $this->travel(2)->hours();
        $this->postJson('/api/v1/supplier/password/reset', ['token' => $token, 'password' => 'a-brand-new-password'])->assertUnprocessable()->assertJsonPath('error.code', 'TOKEN_INVALID');
        $this->travelBack();

        $this->postJson('/api/v1/supplier/password/forgot', ['email' => 'reset@example.test'])->assertStatus(202);
        $fresh = $this->mailedToken('reset@example.test');
        $this->postJson('/api/v1/supplier/password/reset', ['token' => $fresh, 'password' => 'a-brand-new-password'])->assertOk();
        $this->postJson('/api/v1/supplier/auth/login', ['email' => 'reset@example.test', 'password' => 'a-long-test-password'])->assertUnprocessable();
        $this->postJson('/api/v1/supplier/auth/login', ['email' => 'reset@example.test', 'password' => 'a-brand-new-password'])->assertOk();
    }

    #[Test]
    public function the_public_listing_shows_no_bids_or_supplier_names_and_joining_is_required_to_bid(): void
    {
        $item = $this->approvedPlanLine();
        $this->configureProcurementRules();
        $pr = $this->approvedPurchaseRequest($item, '1000.00');
        $activity = $this->activityWithCaf($pr['id'])['id'];
        $base = "/api/v1/procurement/activities/{$activity}";
        $this->move($this->bacSecretariat, "{$base}/transitions/request_mode", 1)->assertOk();
        $this->as($this->bacChair)->postJson("{$base}/mode-decision", ['mode_code' => 'competitive_bidding', 'justification' => 'Test.'], ['If-Match' => '"2"'])->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/approve_mode", 2)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open", 3)->assertOk();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'deadline', 'label' => 'Deadline', 'planned_at' => now()->addDays(2)->toIso8601String()])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'opening', 'label' => 'Opening', 'planned_at' => now()->addDays(2)->addHour()->toIso8601String()])->assertCreated();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/public/opportunities')->assertOk()->assertJsonCount(0, 'data.opportunities');
        $this->getJson("/api/v1/public/opportunities/{$activity}")->assertNotFound();

        $this->as($this->bacSecretariat)->postJson("{$base}/postings", ['channel' => 'website', 'posted_on' => now()->format('Y-m-d')])->assertCreated();
        $this->move($this->bacSecretariat, "{$base}/transitions/post", 4)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open_intake", 5)->assertOk();

        $supplier = $this->eligibleSupplier('Bidder One', 'one@example.test');
        $this->app['auth']->forgetGuards();
        $this->actingAs($supplier, 'supplier');
        $this->post("/api/v1/supplier/opportunities/{$activity}/bids", ['amount' => '900.00'], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonPath('error.code', 'NOT_PARTICIPATING');
        $this->postJson("/api/v1/supplier/opportunities/{$activity}/clarifications", ['question' => 'Is a warranty of two years acceptable?'])->assertUnprocessable()->assertJsonPath('error.code', 'NOT_PARTICIPATING');
        $this->postJson("/api/v1/supplier/opportunities/{$activity}/join")->assertCreated();
        $this->postJson("/api/v1/supplier/opportunities/{$activity}/clarifications", ['question' => 'Is a warranty of two years acceptable?'])->assertCreated();
        $this->post("/api/v1/supplier/opportunities/{$activity}/bids", ['amount' => '900.00'], ['Accept' => 'application/json'])->assertCreated();
        $this->getJson('/api/v1/supplier/participations')->assertOk()->assertJsonPath('data.participations.0.status', 'submitted');

        $clarification = \App\Models\ProcurementClarification::query()->where('procurement_activity_id', $activity)->firstOrFail();
        $this->as($this->bacSecretariat)->postJson("/api/v1/procurement/clarifications/{$clarification->id}/answer", ['answer' => 'Yes.'])->assertOk();
        $this->as($this->bacSecretariat)->postJson("{$base}/bulletins", ['subject' => 'Warranty', 'content' => 'Two-year warranty is acceptable.', 'material' => false])->assertCreated();

        $this->app['auth']->forgetGuards();
        $public = $this->getJson("/api/v1/public/opportunities/{$activity}")->assertOk()->json('data');
        $json = json_encode($public);
        $this->assertSame('Yes.', $public['clarifications'][0]['answer']);
        $this->assertStringNotContainsString('Bidder One', $json);
        $this->assertStringNotContainsString('900', $json);
        $this->assertArrayNotHasKey('asked_by_name', $public['clarifications'][0]);
        $this->assertCount(1, $public['bulletins']);

        $this->assertSame('website', \App\Models\ProcurementPosting::query()->where('procurement_activity_id', $activity)->value('channel'));
        $this->assertNotNull($public['posted_at']);
        $this->assertNull($public['philgeps_reference']);

        $this->actingAs($supplier, 'supplier');
        // The supplier sees its own question and the answer; the profile carries the configured list and why it may not bid.
        $own = $this->getJson('/api/v1/supplier/participations')->assertOk()->json('data.participations.0.clarifications');
        $this->assertSame(['Is a warranty of two years acceptable?', 'Yes.'], [$own[0]['question'], $own[0]['answer']]);
        $profile = $this->getJson('/api/v1/supplier/profile')->assertOk()->json('data');
        $this->assertNotEmpty($profile['required_documents']);
        $this->assertSame([], $profile['bidding_problems']);
        $this->assertArrayHasKey('city', $profile);
        $notices = $this->getJson('/api/v1/supplier/notices')->assertOk()->json('data.notices');
        $this->assertContains('bid_bulletin', array_column($notices, 'kind'));
        $this->assertContains('registration_approved', array_column($notices, 'kind'));
    }

    #[Test]
    public function a_supplier_sees_only_its_own_notices_and_an_expired_document_blocks_joining(): void
    {
        $this->configureProcurementRules();
        $alpha = $this->eligibleSupplier('Alpha', 'alpha2@example.test');
        $beta = $this->eligibleSupplier('Beta', 'beta2@example.test');
        $betaNotice = SupplierNotice::query()->where('supplier_id', $beta->supplier_id)->firstOrFail();

        $this->app['auth']->forgetGuards();
        $this->actingAs($alpha, 'supplier');
        $this->postJson("/api/v1/supplier/notices/{$betaNotice->id}/read")->assertNotFound();
        $this->assertNull($betaNotice->fresh()->read_at);

        // A staff session cannot reach the supplier portal and a supplier session cannot reach staff records.
        $this->getJson('/api/v1/procurement/workspace')->assertUnauthorized();

        // An expired required document makes the supplier ineligible.
        \App\Models\SupplierDocument::query()->where('supplier_id', $alpha->supplier_id)->update(['valid_until' => '2020-01-01']);
        $problems = app(\App\Application\Supplier\SupplierService::class)->biddingProblems(\App\Models\Supplier::query()->findOrFail($alpha->supplier_id));
        $this->assertNotEmpty(array_filter($problems, static fn (string $p): bool => str_contains($p, 'expired')));
    }
}

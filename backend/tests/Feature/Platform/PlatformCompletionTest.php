<?php

declare(strict_types=1);

namespace Tests\Feature\Platform;

use App\Domain\Identity\OfficeScopeType;
use App\Models\NotificationRecord;
use App\Models\Office;
use App\Models\PurchaseRequest;
use App\Models\User;
use App\Models\UserOfficeScope;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Procurement\ProcurementTestCase;

final class PlatformCompletionTest extends ProcurementTestCase
{
    private function otherOfficeEndUser(): User
    {
        $other = Office::query()->where('code', 'PLANNING')->firstOrFail();
        $user = $this->staff('elsewhere@bpms.local', 'Elsewhere', 'end_user', false);
        $user->office_id = $other->id;
        $user->save();
        UserOfficeScope::query()->where('user_id', $user->id)->update(['office_id' => $other->id, 'scope_type' => OfficeScopeType::OwnOffice->value]);

        return $user->fresh();
    }

    #[Test]
    public function search_finds_records_by_number_only_within_permission_and_scope(): void
    {
        $item = $this->approvedPlanLine();
        $pr = $this->approvedPurchaseRequest($item, '1000.00');
        $number = PurchaseRequest::query()->findOrFail($pr['id'])->business_number;

        $mine = $this->as($this->proponent)->getJson('/api/v1/search?q='.$number)->assertOk()->json('data.results');
        $this->assertContains($pr['id'], array_column($mine, 'id'));

        $theirs = $this->as($this->otherOfficeEndUser())->getJson('/api/v1/search?q='.$number)->assertOk()->json('data.results');
        $this->assertNotContains($pr['id'], array_column($theirs, 'id'));

        $this->as($this->proponent)->getJson('/api/v1/search?q=a')->assertUnprocessable()->assertJsonPath('error.code', 'SEARCH_TOO_SHORT');
        $this->as($this->proponent)->getJson('/api/v1/search?q=%25%25')->assertOk();
    }

    #[Test]
    public function the_openapi_document_is_generated_from_every_route(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'openapi');
        $this->artisan('api:openapi', ['--output' => $path])->assertSuccessful();
        $document = json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        @unlink($path);

        $this->assertSame('3.1.0', $document['openapi']);
        $this->assertArrayHasKey('/api/v1/reports/{code}', $document['paths']);
        $this->assertArrayHasKey('/api/v1/procurement/activities/{activity}/transitions/{transition}', $document['paths']);
        $this->assertSame('audit.trail.view', $document['paths']['/api/v1/audit/events']['get']['x-permission']);
        $this->assertSame([['supplierSession' => []]], $document['paths']['/api/v1/supplier/bids']['get']['security']);
        $this->assertArrayNotHasKey('security', $document['paths']['/api/v1/public/opportunities']['get']);
    }

    #[Test]
    public function a_repeated_command_with_the_same_idempotency_key_acts_once(): void
    {
        $this->seatBac();
        $committee = \App\Models\BacCommittee::query()->latest('created_at')->value('id');
        $body = ['bac_committee_id' => $committee, 'type' => 'regular', 'title' => 'Regular meeting', 'scheduled_at' => now()->addDay()->toIso8601String()];
        $headers = ['Idempotency-Key' => 'meeting-key-1'];

        $first = $this->as($this->bacSecretariat)->postJson('/api/v1/bac/meetings', $body, $headers)->assertCreated();
        $second = $this->as($this->bacSecretariat)->postJson('/api/v1/bac/meetings', $body, $headers)->assertCreated();
        $second->assertHeader('Idempotency-Replayed', 'true');
        $this->assertSame($first->json('data.id'), $second->json('data.id'));
        $this->assertDatabaseCount('bac_meetings', 1);

        $this->as($this->bacSecretariat)->postJson('/api/v1/bac/meetings', $body, ['Idempotency-Key' => 'meeting-key-2'])->assertCreated();
        $this->assertDatabaseCount('bac_meetings', 2);
    }

    #[Test]
    public function a_role_notification_reaches_only_holders_whose_scope_covers_the_record(): void
    {
        $outsider = $this->otherOfficeEndUser();
        $item = $this->approvedPlanLine();
        $pr = $this->as($this->proponent)->postJson('/api/v1/procurement/purchase-requests', [
            'final_ppmp_item_id' => $item->id, 'purpose' => 'Notification scope check.',
            'lines' => [['description' => 'x', 'unit' => 'lot', 'quantity' => 1, 'unit_cost' => '100.00']],
        ])->assertCreated()->json('data.id');
        $this->move($this->proponent, "/api/v1/procurement/purchase-requests/{$pr}/transitions/submit", 1)->assertOk();
        $this->move($this->divisionHead, "/api/v1/procurement/purchase-requests/{$pr}/transitions/return", 2, ['reason' => 'Add the specification.'])->assertOk();

        $this->assertTrue(NotificationRecord::query()->where('recipient_id', $this->proponent->id)->where('event_type', 'workflow.procurement.pr.return')->exists());
        $this->assertFalse(NotificationRecord::query()->where('recipient_id', $outsider->id)->exists());
    }

    #[Test]
    public function step_ups_and_email_codes_without_an_email_do_not_share_one_rate_limit_bucket(): void
    {
        \Illuminate\Support\Facades\RateLimiter::clear('auth');

        for ($i = 0; $i < 5; $i++) {
            $this->assertNotSame(429, $this->as($this->budgetOfficer)->postJson('/api/v1/auth/step-up', ['password' => 'wrong'])->status());
        }
        $this->as($this->budgetOfficer)->postJson('/api/v1/auth/step-up', ['password' => 'wrong'])->assertStatus(429);

        // A colleague on the same address, and an anonymous supplier verifying an email, are unaffected.
        $this->assertNotSame(429, $this->as($this->hope)->postJson('/api/v1/auth/step-up', ['password' => 'wrong'])->status());
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/supplier/email/verify', ['token' => str_repeat('x', 48)])->assertUnprocessable()->assertJsonPath('error.code', 'TOKEN_INVALID');
    }

    #[Test]
    public function reminders_are_sent_once_before_a_scheduled_date(): void
    {
        $item = $this->approvedPlanLine();
        $pr = $this->approvedPurchaseRequest($item, '1000.00');
        $activity = $this->activityWithCaf($pr['id'])['id'];
        $base = "/api/v1/procurement/activities/{$activity}";
        $this->referenceList('procurement.modes', ['competitive_bidding' => 'Competitive Bidding (test entry)']);
        $this->move($this->bacSecretariat, "{$base}/transitions/request_mode", 1)->assertOk();
        $this->as($this->bacChair)->postJson("{$base}/mode-decision", ['mode_code' => 'competitive_bidding', 'justification' => 'Test.'], ['If-Match' => '"2"'])->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/approve_mode", 2)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open", 3)->assertOk();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'prebid', 'label' => 'Pre-bid conference', 'planned_at' => now('Asia/Manila')->addDays(3)->setTime(10, 0)->toIso8601String()])->assertCreated();

        $service = app(\App\Application\Notification\ReminderService::class);
        $this->assertSame(0, $service->dispatchDue(now()->addDays(1)->toImmutable()));
        $sent = $service->dispatchDue(now()->toImmutable());
        $this->assertGreaterThan(0, $sent);
        $this->assertTrue(NotificationRecord::query()->where('recipient_id', $this->bacSecretariat->id)->where('event_type', 'reminder.calendar_event')->exists());
        $this->assertFalse(NotificationRecord::query()->where('recipient_id', $this->proponent->id)->where('event_type', 'reminder.calendar_event')->exists());
        $this->assertSame(0, $service->dispatchDue(now()->toImmutable()));
        $this->artisan('notifications:dispatch-deadline-reminders')->assertSuccessful();
    }
}

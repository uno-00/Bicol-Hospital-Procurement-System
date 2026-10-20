<?php

declare(strict_types=1);

namespace Tests\Feature\Procurement;

use App\Models\ProcurementAssignment;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Procurement\ProcurementTestCase;

final class BacProceedingsTest extends ProcurementTestCase
{
    private function committee(): string
    {
        $this->seatBac();

        return (string) \App\Models\BacCommittee::query()->latest('created_at')->value('id');
    }

    #[Test]
    public function a_meeting_is_scheduled_attended_held_and_minuted_with_versioned_corrections(): void
    {
        $committee = $this->committee();
        $meeting = $this->as($this->bacSecretariat)->postJson('/api/v1/bac/meetings', ['bac_committee_id' => $committee, 'type' => 'pre_bid', 'title' => 'Pre-bid conference', 'scheduled_at' => now()->addDay()->toIso8601String(), 'venue' => 'BAC room'])->assertCreated()->json('data.id');
        $this->as($this->proponent)->postJson('/api/v1/bac/meetings', ['bac_committee_id' => $committee, 'type' => 'regular', 'title' => 'x', 'scheduled_at' => now()->toIso8601String()])->assertForbidden();

        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/meetings/{$meeting}/minutes", ['content' => 'x'])->assertUnprocessable()->assertJsonPath('error.code', 'MEETING_NOT_HELD');
        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/meetings/{$meeting}/attendance", ['attendees' => [
            ['user_email' => $this->bacChair->email, 'name' => 'BAC Chairperson', 'kind' => 'member', 'present' => true],
            ['name' => 'Prospective bidder', 'kind' => 'observer', 'present' => true],
        ]])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/meetings/{$meeting}/held")->assertOk();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/meetings/{$meeting}/minutes", ['content' => 'Minutes of the pre-bid conference.'])->assertCreated()->assertJsonPath('data.version', 1);
        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/meetings/{$meeting}/minutes", ['content' => 'Corrected minutes.'])->assertUnprocessable()->assertJsonPath('error.code', 'REASON_REQUIRED');
        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/meetings/{$meeting}/minutes", ['content' => 'Corrected minutes.', 'reason' => 'Attendee list corrected.'])->assertCreated()->assertJsonPath('data.version', 2);
        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/meetings/{$meeting}/cancel", ['reason' => 'x'])->assertUnprocessable()->assertJsonPath('error.code', 'MEETING_NOT_SCHEDULED');

        $view = $this->as($this->hope)->getJson('/api/v1/procurement/workspace')->json('data.collections.bacMeetings.0');
        $this->assertCount(2, $view['minutes']);
        $this->assertCount(2, $view['attendance']);

        $this->expectException(QueryException::class);
        DB::table('bac_meeting_minutes')->where('version', 1)->update(['content' => 'rewritten']);
    }

    /** An assigned-scope evaluator sees BAC records of its own procurements only. */
    #[Test]
    public function meetings_and_resolutions_follow_the_visibility_of_their_procurement(): void
    {
        $refs = $this->ntpIssuedContract();
        $committee = (string) \App\Models\BacCommittee::query()->latest('created_at')->value('id');
        $evaluator = $this->staff('outside-twg@bpms.local', 'Unassigned evaluator', 'twg_evaluator', false);
        $this->as($this->bacSecretariat)->postJson('/api/v1/bac/resolutions', ['type' => 'recommend_award', 'title' => 'Award', 'body' => 'x', 'procurement_activity_id' => $refs['activity']])->assertCreated();
        $this->as($this->bacSecretariat)->postJson('/api/v1/bac/resolutions', ['type' => 'other', 'title' => 'General', 'body' => 'x'])->assertCreated();
        $this->as($this->bacSecretariat)->postJson('/api/v1/bac/meetings', ['bac_committee_id' => $committee, 'type' => 'regular', 'title' => 'Tied', 'scheduled_at' => now()->toIso8601String(), 'procurement_activity_id' => $refs['activity']])->assertCreated();

        $view = $this->as($evaluator)->getJson('/api/v1/procurement/workspace')->json('data.collections');
        $this->assertSame([], $view['bacResolutions']);
        $this->assertSame([], $view['bacMeetings']);

        $this->as($this->bacSecretariat)->postJson("/api/v1/procurement/activities/{$refs['activity']}/assignments", ['user_email' => $evaluator->email, 'role' => 'twg_member'])->assertCreated();
        $view = $this->as($evaluator)->getJson('/api/v1/procurement/workspace')->json('data.collections');
        $this->assertSame(['Award'], array_column($view['bacResolutions'], 'title'), 'The general resolution stays with those who see the committee.');
        $this->assertSame(['Tied'], array_column($view['bacMeetings'], 'title'));

        $this->assertCount(2, $this->as($this->hope)->getJson('/api/v1/procurement/workspace')->json('data.collections.bacResolutions'));
    }

    #[Test]
    public function a_resolution_is_approved_by_someone_else_frozen_and_linked_to_the_award(): void
    {
        $refs = $this->ntpIssuedContract();
        $resolution = $this->as($this->bacSecretariat)->postJson('/api/v1/bac/resolutions', ['type' => 'recommend_award', 'title' => 'Recommending award', 'body' => 'RESOLVED to recommend the award.', 'procurement_activity_id' => $refs['activity']])->assertCreated();
        $id = $resolution->json('data.id');
        $this->as($this->bacSecretariat)->patchJson("/api/v1/bac/resolutions/{$id}", ['body' => 'RESOLVED, as amended.'], ['If-Match' => '"1"'])->assertOk();
        $this->move($this->bacSecretariat, "/api/v1/bac/resolutions/{$id}/transitions/submit", 1)->assertOk();
        $this->grantPermission($this->bacSecretariat, 'bac.resolution.approve');
        // Separation of duties: the person who submitted cannot approve, even with the permission.
        $this->move($this->bacSecretariat, "/api/v1/bac/resolutions/{$id}/transitions/approve", 2)->assertUnprocessable();
        $this->move($this->bacChair, "/api/v1/bac/resolutions/{$id}/transitions/return", 2)->assertUnprocessable()->assertJsonPath('error.code', 'REASON_REQUIRED');
        $this->move($this->bacChair, "/api/v1/bac/resolutions/{$id}/transitions/approve", 2)->assertOk();
        $this->assertNotNull(\App\Models\BacResolution::query()->findOrFail($id)->content_hash);
        $this->as($this->bacSecretariat)->patchJson("/api/v1/bac/resolutions/{$id}", ['body' => 'x'], ['If-Match' => '"3"'])->assertUnprocessable()->assertJsonPath('error.code', 'RESOLUTION_NOT_EDITABLE');

        $this->expectException(QueryException::class);
        DB::table('bac_resolutions')->where('id', $id)->update(['body' => 'rewritten']);
    }

    #[Test]
    public function only_an_approved_award_resolution_of_the_same_activity_can_back_the_award(): void
    {
        $refs = $this->ntpIssuedContract();
        $draft = $this->as($this->bacSecretariat)->postJson('/api/v1/bac/resolutions', ['type' => 'recommend_award', 'title' => 'x', 'body' => 'x', 'procurement_activity_id' => $refs['activity']])->assertCreated()->json('data.id');
        // The award is already recorded; the service check is exercised directly.
        $this->expectException(\App\Support\Api\Exceptions\BusinessValidationException::class);
        app(\App\Application\Bidding\AwardService::class)->recordResolution(\App\Models\ProcurementActivity::query()->findOrFail($refs['activity']), '', now()->format('Y-m-d'), 'x', $this->bacSecretariat, null, $draft);
    }

    #[Test]
    public function the_coi_policy_makes_assigned_evaluators_declare_before_acting(): void
    {
        $item = $this->approvedPlanLine();
        $pr = $this->approvedPurchaseRequest($item, '1000.00');
        $activity = $this->activityWithCaf($pr['id'])['id'];
        $this->as($this->bacSecretariat)->postJson("/api/v1/procurement/activities/{$activity}/assignments", ['user_email' => $this->twg->email, 'role' => 'twg_lead'])->assertCreated();
        $assignment = ProcurementAssignment::query()->where('procurement_activity_id', $activity)->firstOrFail();
        $bac = app(\App\Application\BAC\BacService::class);
        $act = \App\Models\ProcurementActivity::query()->findOrFail($activity);

        $this->assertTrue($bac->isAssigned($act, $this->twg));
        $this->activatePolicy('bac.coi_declaration_required');
        $this->assertFalse($bac->isAssigned($act, $this->twg));

        $this->as($this->bacSecretariat)->postJson("/api/v1/procurement/assignments/{$assignment->id}/declaration", ['declaration' => 'no_conflict', 'statement' => 'x'])->assertForbidden();
        $this->as($this->twg)->postJson("/api/v1/procurement/assignments/{$assignment->id}/declaration", ['declaration' => 'no_conflict', 'statement' => 'No relationship with any bidder.'])->assertCreated();
        $this->assertTrue($bac->isAssigned($act, $this->twg));
        $this->as($this->twg)->postJson("/api/v1/procurement/assignments/{$assignment->id}/declaration", ['declaration' => 'conflict', 'statement' => 'A bidder is a relative.'])->assertCreated();
        $this->assertFalse($bac->isAssigned($act, $this->twg));
    }

    #[Test]
    public function a_suspended_activity_cannot_move_forward_until_resumed(): void
    {
        $item = $this->approvedPlanLine();
        $pr = $this->approvedPurchaseRequest($item, '1000.00');
        $activity = $this->activityWithCaf($pr['id'])['id'];
        $base = "/api/v1/procurement/activities/{$activity}";

        $this->as($this->bacSecretariat)->postJson("{$base}/suspend", ['reason' => ''])->assertUnprocessable();
        $this->as($this->proponent)->postJson("{$base}/suspend", ['reason' => 'x'])->assertForbidden();
        $this->as($this->bacSecretariat)->postJson("{$base}/suspend", ['reason' => 'Pending review of the specifications.'])->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/request_mode", 1)->assertUnprocessable()->assertJsonPath('error.code', 'GATE_BLOCKED');
        $this->as($this->bacSecretariat)->postJson("{$base}/suspend", ['reason' => 'again'])->assertUnprocessable()->assertJsonPath('error.code', 'SUSPENSION_UNCHANGED');
        $this->as($this->bacSecretariat)->postJson("{$base}/resume", ['reason' => 'Specifications confirmed.'])->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/request_mode", 1)->assertOk();
        $this->assertDatabaseCount('procurement_suspensions', 2);
    }
}

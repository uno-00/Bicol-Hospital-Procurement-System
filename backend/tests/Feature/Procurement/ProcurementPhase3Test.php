<?php

declare(strict_types=1);

namespace Tests\Feature\Procurement;

use App\Application\Budget\ProcurementLedger;
use App\Models\BidSubmission;
use App\Models\Caf;
use App\Models\FundLedgerEntry;
use App\Models\PostQualification;
use App\Models\ProjectProposal;
use App\Models\Supplier;
use App\Models\SupplierAccount;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Procurement\ProcurementTestCase;

final class ProcurementPhase3Test extends ProcurementTestCase
{
    private function ledgerSum(string $prId, array $types): string
    {
        return array_reduce(FundLedgerEntry::query()->where('purchase_request_id', $prId)->whereIn('entry_type', $types)->pluck('amount')->all(), static fn (string $c, $a): string => bcadd($c, (string) $a, 2), '0.00');
    }

    private function bid(SupplierAccount $account, string $activity, string $amount): string
    {
        $this->app['auth']->forgetGuards();
        $this->actingAs($account, 'supplier');
        $this->postJson("/api/v1/supplier/opportunities/{$activity}/join")->assertCreated();

        return $this->post("/api/v1/supplier/opportunities/{$activity}/bids", ['amount' => $amount, 'bid_security_form' => 'Bid Securing Declaration', 'files' => [$this->pdfFile('technical.pdf')]], ['Accept' => 'application/json'])
            ->assertCreated()->json('data.id');
    }

    #[Test]
    public function a_procurement_runs_from_purchase_request_to_notice_to_proceed_through_every_control(): void
    {
        $item = $this->approvedPlanLine();
        $this->configureProcurementRules();
        $this->seatBac();
        $pr = $this->approvedPurchaseRequest($item, (string) $item->amount);

        // Approval reserved the PR total on the division's allocation.
        $this->assertSame(bcadd((string) $item->amount, '0', 2), $this->ledgerSum($pr['id'], [ProcurementLedger::RESERVATION]));

        // CAF: issuing needs step-up, then converts the reservation into a commitment and locks the amount.
        $caf = $this->as($this->budgetOfficer)->postJson("/api/v1/budget/purchase-requests/{$pr['id']}/caf", ['object_of_expenditure' => '5-02-03-070'])->assertCreated()->json('data.id');
        $this->app->instance(\App\Application\Identity\StepUp\StepUpAuthProvider::class, new \App\Application\Identity\StepUp\NullStepUpAuthProvider);
        $this->as($this->budgetOfficer)->postJson("/api/v1/budget/cafs/{$caf}/issue", [], ['If-Match' => '"1"'])->assertForbidden()->assertJsonPath('error.code', 'STEP_UP_UNAVAILABLE');
        $this->app->instance(\App\Application\Identity\StepUp\StepUpAuthProvider::class, new \Tests\Support\Identity\VerifiedStepUpAuthProvider);
        $this->as($this->budgetOfficer)->postJson("/api/v1/budget/cafs/{$caf}/issue", [], ['If-Match' => '"1"'])->assertOk()->assertJsonPath('data.status', 'issued');
        $this->assertSame('0.00', $this->ledgerSum($pr['id'], [ProcurementLedger::RESERVATION, ProcurementLedger::RESERVATION_RELEASE]));
        $this->assertSame(bcadd((string) $item->amount, '0', 2), $this->ledgerSum($pr['id'], [ProcurementLedger::COMMITMENT]));

        try {
            DB::table('cafs')->where('id', $caf)->update(['amount' => '1.00']);
            $this->fail('An issued CAF amount was changed.');
        } catch (QueryException) {
        }

        // Activity, mode decided by a person with a justification.
        $activity = $this->as($this->bacSecretariat)->postJson('/api/v1/procurement/activities', ['purchase_request_id' => $pr['id']])->assertCreated()->json('data.id');
        $base = "/api/v1/procurement/activities/{$activity}";
        $this->move($this->bacSecretariat, "{$base}/transitions/request_mode", 1)->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/approve_mode", 2)->assertUnprocessable()->assertJsonPath('error.code', 'GATE_BLOCKED');
        $this->as($this->bacChair)->postJson("{$base}/mode-decision", ['mode_code' => 'competitive_bidding', 'justification' => 'Test justification.'], ['If-Match' => '"2"'])->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/approve_mode", 2)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open", 3)->assertOk();

        // Calendar, posting (recorded, not transmitted), intake.
        $deadline = now()->addDays(2)->startOfMinute();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'deadline', 'label' => 'Bid submission deadline', 'planned_at' => $deadline->toIso8601String()])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'opening', 'label' => 'Bid opening', 'planned_at' => $deadline->copy()->addHour()->toIso8601String(), 'venue' => 'BAC Conference Room'])->assertCreated();
        $this->move($this->bacSecretariat, "{$base}/transitions/post", 4)->assertUnprocessable();
        $this->as($this->bacSecretariat)->postJson("{$base}/postings", ['channel' => 'philgeps', 'posted_on' => now()->format('Y-m-d')])->assertUnprocessable()->assertJsonPath('error.code', 'POSTING_REFERENCE_REQUIRED');
        $this->as($this->bacSecretariat)->postJson("{$base}/postings", ['channel' => 'philgeps', 'reference' => 'TEST-REF-001', 'posted_on' => now()->format('Y-m-d')])->assertCreated()->assertJsonPath('data.transmitted_by_bpms', false);
        $this->move($this->bacSecretariat, "{$base}/transitions/post", 4)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open_intake", 5)->assertOk();

        // A material bulletin moves the deadline, keeping the old date and the reason.
        $deadline = $deadline->copy()->addDay();
        $this->as($this->bacSecretariat)->postJson("{$base}/bulletins", ['subject' => 'Extension', 'content' => 'Specifications clarified.', 'material' => true, 'new_deadline' => $deadline->toIso8601String(), 'new_opening' => $deadline->copy()->addHour()->toIso8601String(), 'reason' => 'Material change to the specifications.'])->assertCreated();
        $this->assertDatabaseCount('procurement_calendar_changes', 2);

        // Three suppliers bid; the amounts are sealed.
        $alpha = $this->eligibleSupplier('Alpha Medical Supply', 'alpha@example.test');
        $beta = $this->eligibleSupplier('Beta Diagnostics', 'beta@example.test');
        $gamma = $this->eligibleSupplier('Gamma Trading', 'gamma@example.test');
        $bidAlpha = $this->bid($alpha, $activity, '480000.00');
        $bidBeta = $this->bid($beta, $activity, '450000.00');
        $bidGamma = $this->bid($gamma, $activity, '470000.00');

        $row = DB::table('bid_submissions')->where('id', $bidBeta)->first();
        $this->assertNull($row->amount_as_read);
        $this->assertStringNotContainsString('450000', $row->sealed_payload);
        $this->assertFalse(\App\Models\AuditEvent::query()->get()->contains(static fn ($event): bool => str_contains(json_encode([$event->old_data, $event->new_data]), '450000')), 'A sealed amount reached the audit trail.');
        $this->as($this->bacChair)->getJson("/api/v1/bidding/submissions/{$bidBeta}")->assertForbidden()->assertJsonPath('error.code', 'BID_SEALED');

        $workspace = $this->as($this->bacSecretariat)->getJson('/api/v1/procurement/workspace')->assertOk()->json('data.collections.bidSubmissions');
        $this->assertCount(3, $workspace);
        $this->assertNull($workspace[0]['bidAmount']);

        try {
            DB::table('bid_submissions')->where('id', $bidBeta)->update(['amount_as_read' => '1.00']);
            $this->fail('A sealed bid amount was written before the opening.');
        } catch (QueryException) {
        }

        // Intake closes only after the deadline; a late bid is refused and kept.
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/close-intake")->assertUnprocessable()->assertJsonPath('error.code', 'INTAKE_BEFORE_DEADLINE');
        $this->travelTo($deadline->copy()->addMinutes(5));
        $late = $this->eligibleSupplier('Late Supplies', 'late@example.test');
        $this->actingAs($late, 'supplier');
        $this->post("/api/v1/supplier/opportunities/{$activity}/bids", ['amount' => '1.00'], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonPath('error.code', 'BID_LATE');
        $this->assertDatabaseHas('bid_submission_rejections', ['reason' => 'late']);
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/close-intake")->assertOk()->assertJsonPath('data.received_count', 3);

        // Opening: quorum, observers and video by the configured rule; step-up held.
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/attendance", ['user_email' => $this->bacChair->email, 'present' => true])->assertCreated();
        $this->move($this->bacChair, "{$base}/transitions/open_bids", 6)->assertUnprocessable()->assertJsonPath('error.code', 'GATE_BLOCKED');
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/attendance", ['user_email' => $this->bacMember->email, 'present' => true])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/observers", ['name' => 'Observer Name', 'organization' => 'Civil society (test)', 'kind' => 'cso'])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/video", ['reference' => 'video://test-opening'])->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/open_bids", 6)->assertOk();
        $this->assertSame('450000.00', (string) BidSubmission::query()->findOrFail($bidBeta)->amount_as_read);
        $this->as($this->bacChair)->getJson("/api/v1/bidding/submissions/{$bidBeta}")->assertOk()->assertJsonPath('data.amount_as_read', '450000.00');

        // Evaluation by the assigned TWG; corrections are new versions.
        $this->as($this->bacSecretariat)->postJson("{$base}/assignments", ['user_email' => $this->twg->email, 'role' => 'twg_lead'])->assertCreated();
        $this->move($this->bacSecretariat, "{$base}/transitions/start_evaluation", 7)->assertOk();
        $evaluate = fn ($user, $bidId, $kind, $result, $data = [], $reason = null) => $this->as($user)->postJson("/api/v1/bidding/activities/{$activity}/submissions/{$bidId}/evaluation", array_filter(['kind' => $kind, 'result' => $result, 'data' => $data, 'reason' => $reason]));

        $this->as($this->bacChair)->postJson("/api/v1/bidding/activities/{$activity}/submissions/{$bidBeta}/evaluation", ['kind' => 'technical', 'result' => 'pass'])->assertForbidden();

        foreach ([$bidAlpha => '480000.00', $bidBeta => '450000.00', $bidGamma => '470000.00'] as $bidId => $amount) {
            $evaluate($this->bacSecretariat, $bidId, 'completeness', 'complete')->assertCreated();
            $evaluate($this->bacChair, $bidId, 'eligibility', 'eligible')->assertCreated();
            $evaluate($this->twg, $bidId, 'technical', 'pass')->assertCreated();
            $evaluate($this->twg, $bidId, 'financial', 'pass', ['calculated_amount' => $amount])->assertCreated();
        }

        $evaluate($this->twg, $bidGamma, 'technical', 'fail', ['notes' => 'Throughput below specification.'])->assertUnprocessable()->assertJsonPath('error.code', 'REASON_REQUIRED');
        $evaluate($this->twg, $bidGamma, 'technical', 'fail', ['notes' => 'Throughput below specification.'], 'Re-test showed 300 tests per hour.')->assertCreated()->assertJsonPath('data.version', 2);

        $this->as($this->bacChair)->postJson("/api/v1/bidding/activities/{$activity}/ranking", ['submission_ids' => [$bidBeta, $bidGamma, $bidAlpha]])->assertUnprocessable()->assertJsonPath('error.code', 'RANKING_NOT_RESPONSIVE');
        $this->as($this->bacChair)->postJson("/api/v1/bidding/activities/{$activity}/ranking", ['submission_ids' => [$bidBeta, $bidAlpha]])->assertCreated();
        $this->move($this->bacChair, "{$base}/transitions/rank", 8)->assertUnprocessable();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/abstract")->assertCreated();
        $this->as($this->bacChair)->postJson("/api/v1/bidding/activities/{$activity}/ranking", ['submission_ids' => [$bidBeta, $bidAlpha], 'reason' => 'Recorded after the abstract.'])->assertCreated();
        $this->move($this->bacChair, "{$base}/transitions/rank", 8)->assertOk();

        // Post-qualification: the first-ranked fails, the next-ranked passes.
        $first = PostQualification::query()->where('bid_submission_id', $bidBeta)->firstOrFail();
        $this->as($this->twg)->postJson("/api/v1/bidding/post-qualifications/{$first->id}/findings", ['findings' => ['legal' => 'fail', 'note' => 'Expired licence']])->assertOk();
        $this->as($this->bacChair)->postJson("/api/v1/bidding/post-qualifications/{$first->id}/decision", ['decision' => 'fail'])->assertUnprocessable();
        $this->as($this->bacChair)->postJson("/api/v1/bidding/post-qualifications/{$first->id}/decision", ['decision' => 'fail', 'reason' => 'Licence expired before the opening.'])->assertOk();
        $second = PostQualification::query()->where('bid_submission_id', $bidAlpha)->firstOrFail();
        $this->assertSame(2, $second->rank);
        $this->as($this->twg)->postJson("/api/v1/bidding/post-qualifications/{$second->id}/findings", ['findings' => ['legal' => 'pass', 'technical' => 'pass', 'financial' => 'pass']])->assertOk();
        $this->as($this->bacChair)->postJson("/api/v1/bidding/post-qualifications/{$second->id}/decision", ['decision' => 'pass'])->assertOk();

        // A pending protest blocks the recommendation as a gate.
        $protest = $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/protests", ['kind' => 'motion_for_reconsideration', 'supplier_id' => $beta->supplier_id, 'contested_decision' => 'Post-qualification failure', 'grounds' => 'Licence was renewed.'])->assertCreated()->json('data.id');
        $award = $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/resolution", ['resolution_number' => 'BAC-RES-TEST-01', 'resolution_date' => now()->format('Y-m-d'), 'summary' => 'Recommending award to the second-ranked bidder.'])->assertCreated();
        $this->assertSame('480000.00', $award->json('data.amount'));
        $this->move($this->bacSecretariat, "{$base}/transitions/recommend", 9)->assertUnprocessable()->assertJsonPath('error.code', 'GATE_BLOCKED');
        $this->as($this->bacChair)->postJson("/api/v1/bidding/protests/{$protest}/resolve", ['decision' => 'denied', 'reason' => 'The licence was renewed after the deadline.'])->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/recommend", 9)->assertOk();

        // Award: conflict check, HoPE approval, Notice of Award with EPA confirmed by override.
        $this->move($this->hope, "{$base}/transitions/approve_award", 10)->assertUnprocessable();
        $this->as($this->legal)->postJson('/api/v1/bidding/awards/'.$award->json('data.id').'/conflict-check', ['items' => [['item' => 'Relationship to BAC members (test)', 'answer' => 'clear']]])->assertOk();
        $this->move($this->hope, "{$base}/transitions/approve_award", 10)->assertOk();
        $this->move($this->hope, "{$base}/transitions/issue_noa", 11)->assertUnprocessable()->assertJsonPath('error.code', 'GATE_OVERRIDE_REQUIRED');
        $this->move($this->hope, "{$base}/transitions/issue_noa", 11, ['override_reason' => 'EPA compliance confirmed by HoPE.'])->assertOk();

        // Contract and signature ladder, performance security, NTP with step-up.
        $contract = $this->as($this->procurementOfficer)->postJson("/api/v1/contracts/from-activity/{$activity}", ['terms' => 'Delivery within 60 days.'])->assertCreated();
        $contractId = $contract->json('data.id');
        $this->assertSame(['supplier', 'hope'], $contract->json('data.signature_ladder'));
        $this->as($this->hope)->postJson("/api/v1/contracts/{$contractId}/signatures", ['signatory_role' => 'supplier', 'signatory_name' => 'Alpha representative'])->assertUnprocessable()->assertJsonPath('error.code', 'CONTRACT_NOT_FOR_SIGNATURE');
        $this->as($this->legal)->postJson("/api/v1/contracts/{$contractId}/legal-review", ['remarks' => 'In order.'])->assertOk();
        $this->as($this->hope)->postJson("/api/v1/contracts/{$contractId}/signatures", ['signatory_role' => 'hope', 'signatory_name' => 'HoPE'])->assertUnprocessable()->assertJsonPath('error.code', 'SIGNATURE_OUT_OF_ORDER');
        $this->as($this->hope)->postJson("/api/v1/contracts/{$contractId}/signatures", ['signatory_role' => 'supplier', 'signatory_name' => 'Alpha representative', 'evidence_reference' => 'Signed copy (test)'])->assertOk();
        $this->as($this->hope)->postJson("/api/v1/contracts/{$contractId}/signatures", ['signatory_role' => 'hope', 'signatory_name' => 'HoPE'])->assertOk()->assertJsonPath('data.status', 'signed');

        $this->move($this->hope, "{$base}/transitions/issue_ntp", 13)->assertUnprocessable();
        $this->as($this->procurementOfficer)->postJson("/api/v1/contracts/{$contractId}/performance-security", ['form' => 'Surety bond', 'amount' => '48000.00', 'reference' => 'SB-TEST-1'])->assertCreated();
        $this->as($this->procurementOfficer)->postJson("/api/v1/contracts/{$contractId}/performance-security/validate")->assertOk();
        $this->move($this->hope, "{$base}/transitions/issue_ntp", 13)->assertOk()->assertJsonPath('data.state', 'ntp_issued');

        try {
            DB::table('contracts')->where('id', $contractId)->update(['amount' => '1.00']);
            $this->fail('A signed contract was changed.');
        } catch (QueryException) {
        }

        $view = $this->as($this->hope)->getJson('/api/v1/procurement/workspace')->assertOk()->json('data.collections');
        $this->assertSame('ntp_issued', $view['procurementActivities'][0]['status']);
        $this->assertNotNull($view['contracts'][0]['ntp']['number']);
        $this->assertSame('noa_issued', $view['awards'][0]['status']);
    }

    #[Test]
    public function a_purchase_request_needs_an_approved_plan_line_and_stays_within_it(): void
    {
        $item = $this->approvedPlanLine();

        $this->as($this->proponent)->postJson('/api/v1/procurement/purchase-requests', ['final_ppmp_item_id' => str_repeat('0', 26), 'purpose' => 'x', 'lines' => [['description' => 'x', 'unit' => 'lot', 'quantity' => 1, 'unit_cost' => 1]]])
            ->assertUnprocessable()->assertJsonPath('error.code', 'PR_PLAN_LINE_REQUIRED');

        $this->as($this->proponent)->postJson('/api/v1/procurement/purchase-requests', ['final_ppmp_item_id' => $item->id, 'purpose' => 'x', 'lines' => [['description' => 'x', 'unit' => 'lot', 'quantity' => 1, 'unit_cost' => bcadd((string) $item->amount, '1', 2)]]])
            ->assertUnprocessable()->assertJsonPath('error.code', 'PR_EXCEEDS_PLAN_LINE');

        $pr = $this->as($this->proponent)->postJson('/api/v1/procurement/purchase-requests', ['final_ppmp_item_id' => $item->id, 'purpose' => 'Part one.', 'lines' => [['description' => 'x', 'unit' => 'lot', 'quantity' => 1, 'unit_cost' => '100.00']]])->assertCreated();

        // Inherited planning fields are ignored on update.
        $this->as($this->proponent)->patchJson('/api/v1/procurement/purchase-requests/'.$pr->json('data.id'), ['fund_id' => str_repeat('1', 26), 'purpose' => 'Part one, corrected.'], ['If-Match' => '"1"'])->assertOk();
        $this->assertDatabaseHas('purchase_requests', ['id' => $pr->json('data.id'), 'fund_id' => $item->fund_id, 'purpose' => 'Part one, corrected.']);

        // The submitter cannot endorse their own PR, and a division head of another office cannot see it.
        $id = $pr->json('data.id');
        $this->move($this->proponent, "/api/v1/procurement/purchase-requests/{$id}/transitions/submit", 1)->assertOk();
        $this->move($this->proponent, "/api/v1/procurement/purchase-requests/{$id}/transitions/endorse", 2)->assertForbidden();
        $this->move($this->divisionHead, "/api/v1/procurement/purchase-requests/{$id}/transitions/return", 2)->assertUnprocessable()->assertJsonPath('error.code', 'REASON_REQUIRED');
    }

    #[Test]
    public function the_myca_gate_blocks_a_multi_year_project_until_a_valid_myca_is_recorded(): void
    {
        $item = $this->approvedPlanLine();
        ProjectProposal::query()->whereKey($item->project_proposal_id)->update(['requires_myca' => true]);

        $pr = $this->as($this->proponent)->postJson('/api/v1/procurement/purchase-requests', ['final_ppmp_item_id' => $item->id, 'purpose' => 'Multi-year service.', 'lines' => [['description' => 'Service', 'unit' => 'lot', 'quantity' => 1, 'unit_cost' => '1000.00']]])->assertCreated()->json('data.id');
        $this->move($this->proponent, "/api/v1/procurement/purchase-requests/{$pr}/transitions/submit", 1)->assertUnprocessable()->assertJsonPath('error.code', 'GATE_BLOCKED');

        $myca = $this->as($this->proponent)->postJson('/api/v1/myca/requests', ['project_proposal_id' => $item->project_proposal_id, 'title' => 'MYCA for the service', 'year_amounts' => ['2027' => '1000.00', '2028' => '1000.00'], 'justification' => 'Multi-year contract.'])->assertCreated()->json('data.id');
        $this->move($this->proponent, "/api/v1/myca/requests/{$myca}/transitions/submit", 1)->assertOk();
        $this->move($this->divisionHead, "/api/v1/myca/requests/{$myca}/transitions/endorse", 2)->assertOk();
        $this->move($this->budgetOfficer, "/api/v1/myca/requests/{$myca}/transitions/record_issuance", 3)->assertUnprocessable()->assertJsonPath('error.code', 'GATE_BLOCKED');
        $this->as($this->budgetOfficer)->post("/api/v1/myca/requests/{$myca}/issuance", [
            'issuance_reference' => 'MYCA-TEST-1', 'issuing_authority' => 'Recorded from the official document (test)', 'issued_on' => '2026-10-01',
            'valid_from' => '2026-10-01', 'valid_to' => '2028-12-31', 'evidence' => $this->pdfFile('myca.pdf'),
        ], ['Accept' => 'application/json'])->assertOk();
        $this->move($this->budgetOfficer, "/api/v1/myca/requests/{$myca}/transitions/record_issuance", 3)->assertOk();

        $this->move($this->proponent, "/api/v1/procurement/purchase-requests/{$pr}/transitions/submit", 1)->assertOk();
    }

    #[Test]
    public function bids_are_refused_while_key_custody_is_undecided_and_the_opening_waits_for_the_quorum_rule(): void
    {
        $item = $this->approvedPlanLine();
        $this->referenceList('procurement.modes', ['competitive_bidding' => 'Competitive Bidding (test entry)']);
        $pr = $this->approvedPurchaseRequest($item, '1000.00');
        $activity = $this->activityWithCaf($pr['id'])['id'];
        $base = "/api/v1/procurement/activities/{$activity}";
        $this->move($this->bacSecretariat, "{$base}/transitions/request_mode", 1)->assertOk();
        $this->as($this->bacChair)->postJson("{$base}/mode-decision", ['mode_code' => 'competitive_bidding', 'justification' => 'Test.'], ['If-Match' => '"2"'])->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/approve_mode", 2)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open", 3)->assertOk();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'deadline', 'label' => 'Deadline', 'planned_at' => now()->addDay()->toIso8601String()])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'opening', 'label' => 'Opening', 'planned_at' => now()->addDay()->addHour()->toIso8601String()])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("{$base}/postings", ['channel' => 'website', 'posted_on' => now()->format('Y-m-d')])->assertCreated();
        $this->move($this->bacSecretariat, "{$base}/transitions/post", 4)->assertOk();

        config(['bidding.key_custody' => 'undecided']);
        $this->app->forgetInstance(\App\Domain\Bidding\SealedBidVault::class);
        $this->move($this->bacSecretariat, "{$base}/transitions/open_intake", 5)->assertUnprocessable()->assertJsonPath('error.code', 'GATE_BLOCKED');

        config(['bidding.key_custody' => 'local_test']);
        $this->app->forgetInstance(\App\Domain\Bidding\SealedBidVault::class);
        $this->move($this->bacSecretariat, "{$base}/transitions/open_intake", 5)->assertOk();
        $this->travel(2)->days();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/close-intake")->assertOk();

        $response = $this->move($this->bacChair, "{$base}/transitions/open_bids", 6)->assertUnprocessable();
        $this->assertStringContainsString('open item 7', json_encode($response->json('error')));
        $this->assertStringContainsString('open item 6', json_encode($response->json('error')));
    }

    #[Test]
    public function an_ineligible_supplier_cannot_bid_and_eligibility_changes_are_kept(): void
    {
        $item = $this->approvedPlanLine();
        $this->configureProcurementRules();
        $account = $this->eligibleSupplier('Delta Supplies', 'delta@example.test');
        $supplier = Supplier::query()->findOrFail($account->supplier_id);

        $this->as($this->bacSecretariat)->postJson("/api/v1/suppliers/{$supplier->id}/eligibility", ['status' => 'blacklisted', 'reason' => ''])->assertUnprocessable();
        $this->as($this->bacSecretariat)->postJson("/api/v1/suppliers/{$supplier->id}/eligibility", ['status' => 'blacklisted', 'reason' => 'Blacklisting order (test).', 'reference' => 'ORDER-TEST'])->assertOk();
        $this->assertSame(['The supplier is blacklisted.'], app(\App\Application\Supplier\SupplierService::class)->biddingProblems($supplier->fresh()));
        $this->assertDatabaseHas('supplier_status_events', ['supplier_id' => $supplier->id, 'kind' => 'eligibility', 'to_status' => 'blacklisted']);

        $this->expectException(QueryException::class);
        DB::table('supplier_status_events')->where('supplier_id', $supplier->id)->delete();
    }

    #[Test]
    public function cancelling_an_activity_releases_the_caf_commitment(): void
    {
        $item = $this->approvedPlanLine();
        $pr = $this->approvedPurchaseRequest($item, '1000.00');
        $activity = $this->activityWithCaf($pr['id']);

        $this->move($this->bacChair, "/api/v1/procurement/activities/{$activity['id']}/transitions/cancel", 1)->assertUnprocessable()->assertJsonPath('error.code', 'REASON_REQUIRED');
        $this->move($this->bacChair, "/api/v1/procurement/activities/{$activity['id']}/transitions/cancel", 1, ['reason' => 'Requirement withdrawn.'])->assertOk();

        $this->assertSame('0.00', $this->ledgerSum($pr['id'], [ProcurementLedger::COMMITMENT, ProcurementLedger::COMMITMENT_RELEASE]));
        $this->assertNotNull(Caf::query()->findOrFail($activity['caf'])->released_at);
    }

    #[Test]
    public function a_platform_administrator_cannot_issue_a_caf(): void
    {
        $item = $this->approvedPlanLine();
        $pr = $this->approvedPurchaseRequest($item, '1000.00');
        $caf = $this->as($this->budgetOfficer)->postJson("/api/v1/budget/purchase-requests/{$pr['id']}/caf", ['object_of_expenditure' => 'x'])->assertCreated()->json('data.id');

        $admin = $this->staff('platformadmin@bpms.local', 'Platform Administrator', 'platform_administrator');
        $this->grantPermission($admin, 'budget.caf.issue');
        $this->app->instance(\App\Application\Identity\StepUp\StepUpAuthProvider::class, new \Tests\Support\Identity\VerifiedStepUpAuthProvider);
        $this->as($admin)->postJson("/api/v1/budget/cafs/{$caf}/issue", [], ['If-Match' => '"1"'])->assertForbidden();
    }

    #[Test]
    public function a_calendar_time_entered_in_manila_keeps_its_instant(): void
    {
        $item = $this->approvedPlanLine();
        $this->referenceList('procurement.modes', ['competitive_bidding' => 'Competitive Bidding (test entry)']);
        $pr = $this->approvedPurchaseRequest($item, '1000.00');
        $activity = $this->activityWithCaf($pr['id'])['id'];
        $base = "/api/v1/procurement/activities/{$activity}";
        $this->move($this->bacSecretariat, "{$base}/transitions/request_mode", 1)->assertOk();
        $this->as($this->bacChair)->postJson("{$base}/mode-decision", ['mode_code' => 'competitive_bidding', 'justification' => 'Test.'], ['If-Match' => '"2"'])->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/approve_mode", 2)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open", 3)->assertOk();

        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'deadline', 'label' => 'Deadline', 'planned_at' => '2027-03-15T10:00:00+08:00'])->assertCreated();

        $deadline = $this->as($this->bacSecretariat)->getJson('/api/v1/procurement/workspace')->json('data.collections.procurementActivities.0.bidDeadline');
        $this->assertSame('2027-03-15T02:00:00+00:00', \Carbon\CarbonImmutable::parse($deadline)->utc()->toIso8601String());
    }
}

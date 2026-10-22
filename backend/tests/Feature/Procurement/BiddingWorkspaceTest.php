<?php

declare(strict_types=1);

namespace Tests\Feature\Procurement;

use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Procurement\ProcurementTestCase;

/** What the bidding screens read in connected mode. */
final class BiddingWorkspaceTest extends ProcurementTestCase
{
    #[Test]
    public function an_opening_is_listed_as_scheduled_while_bids_are_received_with_its_roster_quorum_and_blockers(): void
    {
        $item = $this->approvedPlanLine();
        $this->configureProcurementRules();
        $this->seatBac();
        $pr = $this->approvedPurchaseRequest($item, (string) $item->amount);
        $activity = $this->activityWithCaf($pr['id'])['id'];
        $base = "/api/v1/procurement/activities/{$activity}";
        $this->move($this->bacSecretariat, "{$base}/transitions/request_mode", 1)->assertOk();
        $this->as($this->bacChair)->postJson("{$base}/mode-decision", ['mode_code' => 'competitive_bidding', 'justification' => 'Test.'], ['If-Match' => '"2"'])->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/approve_mode", 2)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open", 3)->assertOk();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'deadline', 'label' => 'Deadline', 'planned_at' => now()->addDay()->toIso8601String()])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'opening', 'label' => 'Opening', 'planned_at' => now()->addDay()->addHour()->toIso8601String(), 'venue' => 'BAC room'])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("{$base}/postings", ['channel' => 'philgeps', 'reference' => 'TEST-1', 'posted_on' => now()->format('Y-m-d')])->assertCreated();
        $this->move($this->bacSecretariat, "{$base}/transitions/post", 4)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open_intake", 5)->assertOk();

        $opening = $this->as($this->bacSecretariat)->getJson('/api/v1/procurement/workspace')->json('data.collections.bidOpenings.0');
        $this->assertSame('scheduled', $opening['status']);
        $this->assertSame('opening-'.$activity, $opening['id']);
        $this->assertSame('BAC room', $opening['venue']);
        $this->assertNotNull($opening['openingAt']);
        $this->assertSame(['members' => 2, 'observers' => 1], $opening['quorum']);
        $this->assertContains($this->bacChair->email, array_column($opening['roster'], 'memberId'));
        $this->assertNotEmpty($opening['gateProblems'], 'Nobody is recorded present yet, so the configured quorum blocks the opening.');
    }

    #[Test]
    public function contract_preparers_see_noa_awards_and_contract_rows_carry_their_own_context(): void
    {
        $refs = $this->ntpIssuedContract();
        $this->activatePolicy('contract.performance_rating', ['criteria' => ['quality', 'timeliness'], 'scale_max' => 5]);

        $awards = $this->as($this->procurementOfficer)->getJson('/api/v1/procurement/workspace')->json('data.collections.awards');
        $this->assertSame(['noa_issued'], array_values(array_unique(array_column($awards, 'status'))), 'The contract preparer sees awards whose NOA was issued.');

        $accountant = $this->staff('accounting-view@bpms.local', 'Accounting', 'accountant');
        $contract = collect($this->as($accountant)->getJson('/api/v1/procurement/workspace')->json('data.collections.contracts'))->firstWhere('id', $refs['contract']);
        $this->assertSame('Sole Bidder Corp.', $contract['supplierName']);
        $this->assertNotNull($contract['noaNumber']);
        $this->assertNotNull($contract['officeId']);
        $this->assertEquals(['criteria' => ['quality', 'timeliness'], 'scaleMax' => 5], $contract['ratingMethod']);
        $this->assertSame([], $contract['versions']);
    }

    #[Test]
    public function evaluation_and_post_qualification_rows_carry_specifications_findings_and_configured_lists(): void
    {
        $refs = $this->ntpIssuedContract();
        $this->referenceList('bidding.completeness_items', ['eligibility_docs' => 'Eligibility documents (test entry)']);
        $this->referenceList('bidding.postqual_items', ['legal.permit' => 'Business permit verified (test entry)']);
        $collections = $this->as($this->bacChair)->getJson('/api/v1/procurement/workspace')->json('data.collections');

        $evaluation = collect($collections['bidEvaluations'])->firstWhere('activityId', $refs['activity']);
        $this->assertNotEmpty($evaluation['specifications']);
        $this->assertSame([['id' => 'eligibility_docs', 'label' => 'Eligibility documents (test entry)']], $evaluation['completenessItems']);
        $this->assertFalse($evaluation['abstractStale']);
        $this->assertNotNull($evaluation['bidders'][0]['eligibility']['recordedBy']);
        $this->assertNotNull($evaluation['bidders'][0]['financial']['recordedAt']);

        $postQual = collect($collections['postQualifications'])->firstWhere('activityId', $refs['activity']);
        $this->assertSame('passed', $postQual['status']);
        $this->assertSame($this->twg->email, $postQual['twgLead']);
        $this->assertNotNull($postQual['createdAt']);
        $this->assertSame('legal.permit', $postQual['checklistItems'][0]['id']);
    }
}

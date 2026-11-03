<?php

declare(strict_types=1);

namespace Tests\Feature\Procurement;

use App\Application\Bidding\BidOpeningService;
use App\Application\Policy\ReferenceListResolver;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateOutcome;
use App\Infrastructure\Workflow\Gates\AwardEpaGate;
use App\Infrastructure\Workflow\Gates\EpaRuleGate;
use App\Infrastructure\Workflow\Gates\ProcurementGates;
use App\Models\AuditEvent;
use App\Models\BidOpening;
use App\Models\BidOpeningAttendance;
use App\Models\Caf;
use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use App\Models\ProcurementActivity;
use Tests\Support\Procurement\ProcurementTestCase;

/** The rules the IRR of RA No. 12009 fixes: loaded by bpms:load-irr-rules and applied by the gates. */
final class IrrRulesTest extends ProcurementTestCase
{
    public function test_the_loader_replaces_the_stand_ins_with_the_irr_rules_once(): void
    {
        $this->referenceList('procurement.modes', ['competitive_bidding' => 'Competitive Bidding (test entry)', 'shopping' => 'Shopping (test entry)']);
        $standIn = $this->activatePolicy('bidding.opening_quorum', ['min_members_present' => 2, 'min_observers' => 1]);

        $this->artisan('bpms:load-irr-rules', ['--actor' => $this->planningOfficer->email, '--effective-from' => '2026-02-01'])->assertSuccessful();

        $this->assertSame('superseded', $standIn->fresh()->status->value);
        $active = LegalPolicyVersion::query()->where('legal_policy_id', LegalPolicy::query()->where('code', 'bidding.opening_quorum')->value('id'))->where('status', 'active')->sole();
        $this->assertSame('IRR of RA No. 12009, Sec. 42.2 (quorum) and 43.2 (absent observers do not nullify)', $active->legal_source);

        $modes = collect(app(ReferenceListResolver::class)->effectiveItems('procurement.modes', now()))->pluck('label', 'code');
        $this->assertCount(11, $modes);
        $this->assertSame('Competitive Bidding', $modes['competitive_bidding']);
        $this->assertArrayNotHasKey('shopping', $modes->all());
        $this->assertTrue(AuditEvent::query()->where('action', 'policy.version.activated')->exists());
        $this->assertTrue(AuditEvent::query()->where('action', 'reference.item.ended')->exists());

        $versions = LegalPolicyVersion::query()->count();
        $this->artisan('bpms:load-irr-rules', ['--actor' => $this->planningOfficer->email, '--effective-from' => '2026-02-01'])->assertSuccessful();
        $this->assertSame($versions, LegalPolicyVersion::query()->count());
    }

    public function test_the_irr_gates_quorum_and_video_follow_the_irr(): void
    {
        $contract = $this->ntpIssuedContract();
        $this->artisan('bpms:load-irr-rules', ['--actor' => $this->planningOfficer->email, '--effective-from' => '2026-02-01'])->assertSuccessful();
        $activity = ProcurementActivity::query()->findOrFail($contract['activity']);
        $context = new GateContext($activity->workflowInstance, 'issue_noa', $this->hope);

        // EPA (Sec. 12): no condition at Indicative APP approval; the award needs the funding and the Final APP.
        $this->assertSame(GateOutcome::Allow, app(EpaRuleGate::class)->evaluate($context)->outcome);
        $awardGate = collect(app(ProcurementGates::class)->all())->first(fn ($gate): bool => $gate instanceof AwardEpaGate);
        $this->assertSame(GateOutcome::Allow, $awardGate->evaluate($context)->outcome);
        Caf::query()->whereKey($activity->caf_id)->update(['status' => 'released']);
        $blocked = $awardGate->evaluate($context);
        $this->assertSame(GateOutcome::Block, $blocked->outcome);
        $this->assertStringContainsString('Sec. 12.4', $blocked->message);

        // Quorum (Sec. 42.2): the chair and one member seated, both present.
        $openings = app(BidOpeningService::class);
        $this->assertSame([], $openings->quorumProblems($activity));
        $this->assertSame(2, $openings->quorumRequired());
        $opening = BidOpening::query()->where('procurement_activity_id', $activity->id)->firstOrFail();
        BidOpeningAttendance::query()->where('bid_opening_id', $opening->id)->where('user_id', $this->bacChair->id)->update(['present' => false]);
        $problems = $openings->quorumProblems($activity);
        $this->assertCount(2, $problems);
        $this->assertStringContainsString('1 of the 2 BAC members present', $problems[0]);
        $this->assertStringContainsString('Chairperson or the Vice-Chairperson', $problems[1]);

        // Video (Sec. 38.3): Goods above 10,000,000.00 under Competitive Bidding.
        $this->assertFalse($openings->videoRequired($activity));
        $activity->update(['abc' => '10000000.01']);
        $this->assertTrue($openings->videoRequired($activity));
        $activity->update(['mode_code' => 'small_value_procurement']);
        $this->assertFalse($openings->videoRequired($activity));
        $activity->update(['mode_code' => 'competitive_bidding', 'category' => 'Infrastructure and Repairs', 'abc' => '15000000.00']);
        $this->assertFalse($openings->videoRequired($activity));
        $activity->update(['abc' => '20000000.01']);
        $this->assertTrue($openings->videoRequired($activity));
    }
}

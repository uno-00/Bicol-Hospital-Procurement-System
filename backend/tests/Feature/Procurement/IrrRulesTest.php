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

        // Due dates after posting (Sec. 57.1, 63.8, 66.1, 66.2, 66.5, 67.1), from the recorded events.
        $due = collect(app(\App\Application\Procurement\ProcurementActivityService::class)->irrDueDates($activity))->keyBy('section');
        $opened = \Carbon\CarbonImmutable::parse(BidOpening::query()->where('procurement_activity_id', $activity->id)->value('opened_at'))->setTimezone('Asia/Manila')->startOfDay();
        $this->assertSame($opened->addDays(120)->format('Y-m-d'), $due['Sec. 57.1']['dueOn']);
        $this->assertSame($opened->addDays(60)->format('Y-m-d'), $due['Sec. 67.1']['dueOn']);
        $this->assertNotNull($due['Sec. 67.1']['doneOn']);
        $this->assertArrayHasKey('Sec. 66.2', $due->all());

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

    public function test_performance_security_variations_and_protests_follow_the_irr(): void
    {
        $flow = $this->ntpIssuedContract();
        $this->artisan('bpms:load-irr-rules', ['--actor' => $this->planningOfficer->email, '--effective-from' => '2026-02-01'])->assertSuccessful();
        $contract = "/api/v1/contracts/{$flow['contract']}";

        // Sec. 68.4: Goods, contract price 450,000.00.
        $this->as($this->procurementOfficer)->postJson("{$contract}/performance-security", ['form' => 'Surety bond', 'amount' => '134999.99', 'reference' => 'SB-2'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'SECURITY_BELOW_MINIMUM');
        $this->as($this->procurementOfficer)->postJson("{$contract}/performance-security", ['form' => 'Promissory note', 'amount' => '999999.00', 'reference' => 'PN-1'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'SECURITY_FORM_UNKNOWN');
        $row = collect($this->as($this->procurementOfficer)->getJson('/api/v1/procurement/workspace')->assertOk()->json('data.collections.contracts'))->firstWhere('id', $flow['contract']);
        $this->assertSame(['cash' => ['rate' => '5', 'required' => '22500.00'], 'bank' => ['rate' => '5', 'required' => '22500.00'], 'surety' => ['rate' => '30', 'required' => '135000.00']], $row['securityMinimums']);

        // BRHMC's setting (Sec. 68.4 leaves the forms to the Procuring Entity): a form it does not accept is refused.
        $forms = $this->activatePolicy('contract.performance_security_forms', ['forms' => ['cash', 'bank']]);
        $this->as($this->procurementOfficer)->postJson("{$contract}/performance-security", ['form' => 'Surety bond', 'amount' => '135000.00', 'reference' => 'SB-3'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'SECURITY_FORM_NOT_ACCEPTED');
        $row = collect($this->as($this->procurementOfficer)->getJson('/api/v1/procurement/workspace')->assertOk()->json('data.collections.contracts'))->firstWhere('id', $flow['contract']);
        $this->assertSame(['cash', 'bank'], array_keys($row['securityMinimums']));
        $forms->update(['status' => 'superseded']);

        // Sec. 71.1.1: increases up to 10% of 450,000.00; beyond, up to 20%, with the HoPE's approval.
        $order = fn (string $amount, bool $hope = false) => $this->as($this->procurementOfficer)->postJson("{$contract}/variations", ['type' => 'variation_order', 'description' => 'Added units', 'amount_change' => $amount, 'authority_reference' => 'HoPE memo (test)', 'reason' => 'Test.', 'hope_approved' => $hope]);
        $order('45000.00')->assertCreated();
        $order('10.00')->assertUnprocessable()->assertJsonPath('error.code', 'VARIATION_NEEDS_HOPE');
        $order('45000.00', true)->assertCreated();
        $order('10.00', true)->assertUnprocessable()->assertJsonPath('error.code', 'VARIATION_ABOVE_LIMIT');

        // Sec. 83: reconsideration within 3 days of notice; a protest only after a denied reconsideration, within 7 days.
        \App\Models\WorkflowInstance::query()->whereKey(ProcurementActivity::query()->findOrFail($flow['activity'])->workflow_instance_id)->update(['current_state' => 'noa_issued']);
        $supplier = $flow['supplier']->supplier_id;
        $file = fn (string $kind, ?string $notified) => $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$flow['activity']}/protests", ['kind' => $kind, 'supplier_id' => $supplier, 'contested_decision' => 'Post-qualification', 'grounds' => 'Test.', 'notified_on' => $notified]);
        $file('motion_for_reconsideration', null)->assertUnprocessable()->assertJsonPath('error.code', 'PROTEST_NOTICE_DATE_REQUIRED');
        $file('motion_for_reconsideration', now()->subDays(4)->format('Y-m-d'))->assertUnprocessable()->assertJsonPath('error.code', 'PROTEST_LATE');
        $file('protest', now()->format('Y-m-d'))->assertUnprocessable()->assertJsonPath('error.code', 'PROTEST_NEEDS_RECONSIDERATION');
        $motion = $file('motion_for_reconsideration', now()->subDays(3)->format('Y-m-d'))->assertCreated()->json('data.id');
        $this->as($this->bacChair)->postJson("/api/v1/bidding/protests/{$motion}/resolve", ['decision' => 'denied', 'reason' => 'No merit (test).'])->assertOk();
        $file('protest', now()->format('Y-m-d'))->assertCreated();
        $protest = collect($this->as($this->bacSecretariat)->getJson('/api/v1/procurement/workspace')->json('data.collections.bidProtests'))->firstWhere('kind', 'protest');
        $this->assertSame(now()->addDays(7)->format('Y-m-d'), $protest['decisionDueOn']);
        // Sec. 83.2: 0.75% of an ABC up to 50 million.
        $abc = (string) ProcurementActivity::query()->findOrFail($flow['activity'])->abc;
        $this->assertSame(bcdiv(bcmul($abc, '0.75', 4), '100', 2), $protest['protestFee']);
    }

    public function test_the_calendar_observer_invitations_and_amounts_follow_the_irr(): void
    {
        $this->artisan('bpms:load-irr-rules', ['--actor' => $this->planningOfficer->email, '--effective-from' => '2026-02-01'])->assertSuccessful();
        $item = $this->approvedPlanLine();
        $pr = $this->approvedPurchaseRequest($item, (string) $item->amount);
        $activityId = $this->activityWithCaf($pr['id'])['id'];
        $base = "/api/v1/procurement/activities/{$activityId}";
        $this->move($this->bacSecretariat, "{$base}/transitions/request_mode", 1)->assertOk();
        $this->as($this->bacChair)->postJson("{$base}/mode-decision", ['mode_code' => 'competitive_bidding', 'justification' => 'Test.'], ['If-Match' => '"2"'])->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/approve_mode", 2)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open", 3)->assertOk();

        // A deadline tomorrow (on a working day) is too soon after posting today (Sec. 50.3.1).
        $deadline = now('Asia/Manila')->addDay()->setTime(10, 0);
        while ($deadline->isWeekend()) {
            $deadline = $deadline->addDay();
        }
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'deadline', 'label' => 'Deadline', 'planned_at' => $deadline->toIso8601String()])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'opening', 'label' => 'Opening', 'planned_at' => $deadline->addHour()->toIso8601String()])->assertCreated();
        $activities = app(\App\Application\Procurement\ProcurementActivityService::class);
        $activity = ProcurementActivity::query()->findOrFail($activityId);
        $checks = $activities->irrCalendarChecks($activity);
        $this->assertCount(1, $checks);
        $this->assertStringContainsString('Sec. 50.3', $checks[0]);
        $this->assertContains($checks[0], $activities->calendarProblems($activity));

        // On a local test computer the checks can be shown without blocking.
        config(['bidding.irr_deadlines' => 'warn']);
        $this->assertNotContains($checks[0], $activities->calendarProblems($activity));
        config(['bidding.irr_deadlines' => 'enforce']);

        // An ABC of 3,000,000 or more needs a pre-bid conference (Sec. 51.1).
        $activity->update(['abc' => '3000000.00']);
        $this->assertStringContainsString('Sec. 51.1', implode(' ', $activities->irrCalendarChecks($activity)));

        // Sec. 43: the COA, a private group and a CSO, invited 5 days before the opening.
        $openings = app(BidOpeningService::class);
        $invite = fn (string $kind, string $on) => $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activityId}/observer-invitations", ['kind' => $kind, 'name' => 'Observer', 'organization' => 'Org (test)', 'invited_on' => $on, 'reference' => 'BAC letter (test)']);
        $invite('coa', now('Asia/Manila')->subDays(6)->format('Y-m-d'))->assertCreated();
        $invite('cso', now('Asia/Manila')->addDay()->format('Y-m-d'))->assertUnprocessable();
        $problem = implode(' ', $openings->invitationProblems($activity));
        $this->assertStringContainsString('private group', $problem);
        $this->assertStringContainsString('CSO', $problem);
        $this->assertStringNotContainsString('the COA', $problem);

        // Sec. 56.2 bid security per form, and the Sec. 83.2 protest fee, from the ABC.
        $row = collect($this->as($this->bacSecretariat)->getJson('/api/v1/procurement/workspace')->assertOk()->json('data.collections.procurementActivities'))->firstWhere('id', $activityId);
        $this->assertSame(['cash' => ['rate' => '2', 'required' => '60000.00'], 'bank' => ['rate' => '5', 'required' => '150000.00'], 'surety' => ['rate' => '5', 'required' => '150000.00']], $row['bidSecurityMinimums']);
    }
}

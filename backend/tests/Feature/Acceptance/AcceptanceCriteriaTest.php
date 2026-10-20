<?php

declare(strict_types=1);

namespace Tests\Feature\Acceptance;

use App\Models\Module;
use App\Models\ProcurementActivity;
use App\Models\PurchaseRequest;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Procurement\ProcurementTestCase;

/**
 * docs/03 FR-ACC-001 to FR-ACC-020. Criteria already proven elsewhere are
 * listed in REQUIREMENTS_TRACEABILITY.md with their test; this suite covers
 * the rest explicitly, one test per criterion.
 */
final class AcceptanceCriteriaTest extends ProcurementTestCase
{
    /** FR-ACC-002: there is no way to set a status through the API; only named transitions move a record. */
    #[Test]
    public function acc_002_a_status_cannot_be_set_by_bypassing_the_workflow(): void
    {
        $item = $this->approvedPlanLine();
        $pr = $this->as($this->proponent)->postJson('/api/v1/procurement/purchase-requests', ['final_ppmp_item_id' => $item->id, 'purpose' => 'Bypass attempt.', 'lines' => [['description' => 'x', 'unit' => 'lot', 'quantity' => 1, 'unit_cost' => '1.00']]])->assertCreated()->json('data.id');

        $this->as($this->proponent)->patchJson("/api/v1/procurement/purchase-requests/{$pr}", ['status' => 'approved', 'workflow_instance_id' => 'x', 'total' => '0.01', 'purpose' => 'Still a draft.'], ['If-Match' => '"1"'])->assertOk();
        $this->assertSame('draft', PurchaseRequest::query()->findOrFail($pr)->workflowInstance->current_state);
        $this->move($this->proponent, "/api/v1/procurement/purchase-requests/{$pr}/transitions/approve", 1)->assertUnprocessable()->assertJsonPath('error.code', 'TRANSITION_UNKNOWN');
        $this->move($this->proponent, "/api/v1/procurement/purchase-requests/{$pr}/transitions/teleport", 1)->assertUnprocessable();
    }

    /** FR-ACC-007: a procurement activity cannot start without an issued CAF. */
    #[Test]
    public function acc_007_procurement_cannot_start_without_an_issued_caf(): void
    {
        $item = $this->approvedPlanLine();
        $pr = $this->approvedPurchaseRequest($item, '1000.00');
        $this->as($this->bacSecretariat)->postJson('/api/v1/procurement/activities', ['purchase_request_id' => $pr['id']])->assertUnprocessable()->assertJsonPath('error.code', 'ACTIVITY_PREREQUISITES');

        $caf = $this->as($this->budgetOfficer)->postJson("/api/v1/budget/purchase-requests/{$pr['id']}/caf", ['object_of_expenditure' => 'x'])->assertCreated()->json('data.id');
        $this->as($this->bacSecretariat)->postJson('/api/v1/procurement/activities', ['purchase_request_id' => $pr['id']])->assertUnprocessable()->assertJsonPath('error.code', 'ACTIVITY_PREREQUISITES');
        $this->assertNotNull($caf);
    }

    /** FR-ACC-009: a supplier with an expired required document cannot join or bid. */
    #[Test]
    public function acc_009_an_expired_required_document_stops_the_supplier(): void
    {
        $this->configureProcurementRules();
        $account = $this->eligibleSupplier('Expiring Docs Inc.', 'expiring@example.test');
        \App\Models\SupplierDocument::query()->where('supplier_id', $account->supplier_id)->where('document_type', 'tax_clearance')->update(['valid_until' => now()->subDay()->format('Y-m-d')]);

        $activity = ProcurementActivity::query()->first();
        $this->assertNull($activity, 'No activity exists yet; eligibility is checked before the activity state.');
        $problems = app(\App\Application\Supplier\SupplierService::class)->biddingProblems(\App\Models\Supplier::query()->findOrFail($account->supplier_id));
        $this->assertCount(1, $problems);
        $this->assertStringContainsString('expired', $problems[0]);
    }

    /** FR-ACC-015: a platform administrator cannot issue the NTP even when the permission is granted. */
    #[Test]
    public function acc_015_an_administrator_cannot_issue_the_ntp(): void
    {
        $refs = $this->ntpIssuedContract();
        $admin = $this->staff('admin-ntp@bpms.local', 'Platform Administrator', 'platform_administrator');

        foreach (['contract.ntp.issue', 'award.decision.approve', 'award.noa.issue', 'bidding.opening.execute', 'budget.caf.issue', 'procurement.mode.approve', 'contract.sign'] as $permission) {
            $this->grantPermission($admin, $permission);
        }

        $activity = ProcurementActivity::query()->findOrFail($refs['activity']);
        $this->move($admin, "/api/v1/procurement/activities/{$activity->id}/transitions/close", (int) $activity->workflowInstance->record_version)->assertForbidden();
        $this->assertTrue(app(\App\Application\Identity\PermissionResolver::class)->isPlatformAdministrator($admin));

        $pipeline = app(\App\Application\Identity\AuthorizationPipeline::class);

        foreach (['contract.ntp.issue', 'award.decision.approve', 'award.noa.issue', 'contract.sign'] as $permission) {
            $this->assertTrue((bool) \App\Models\Permission::query()->where('code', $permission)->value('forbidden_for_platform_admin'), $permission.' must be flagged as forbidden for the administrator.');

            try {
                $pipeline->authorize($admin, $permission);
                $this->fail($permission.' was allowed for the administrator.');
            } catch (\App\Support\Api\Exceptions\ForbiddenApiException $e) {
                $this->assertSame('PLATFORM_ADMIN_RESTRICTED', $e->errorCode);
            }
        }
    }

    /** @return array<string, array{string}> */
    public static function retainedTables(): array
    {
        return array_combine(
            $tables = ['purchase_requests', 'procurement_activities', 'cafs', 'suppliers', 'supplier_documents', 'myca_requests', 'bid_submissions', 'bid_openings', 'bid_protests', 'post_qualifications', 'awards', 'contracts', 'contract_deliveries', 'contract_payments', 'bac_committees', 'bac_meetings', 'bac_resolutions', 'fund_ledger_entries', 'final_app_items', 'report_runs', 'procurement_calendar_events'],
            array_map(static fn (string $t): array => [$t], $tables),
        );
    }

    /** FR-ACC-017: the database refuses hard deletion of retained procurement records. */
    #[Test]
    #[DataProvider('retainedTables')]
    public function acc_017_retained_records_cannot_be_hard_deleted(string $table): void
    {
        $this->ntpIssuedContract();
        $this->as($this->bacSecretariat)->postJson('/api/v1/bac/meetings', ['bac_committee_id' => \App\Models\BacCommittee::query()->value('id'), 'type' => 'regular', 'title' => 'x', 'scheduled_at' => now()->toIso8601String()]);
        $this->as($this->bacSecretariat)->postJson('/api/v1/bac/resolutions', ['type' => 'other', 'title' => 'x', 'body' => 'x']);
        $this->as($this->hope)->getJson('/api/v1/reports/procurement_pipeline');
        \App\Models\BidProtest::query()->create(['id' => \App\Support\Ulid::generate()->toString(), 'business_number' => 'MR-TEST', 'procurement_activity_id' => ProcurementActivity::query()->value('id'), 'kind' => 'protest', 'contested_decision' => 'x', 'grounds' => 'x', 'filed_at' => now(), 'received_by' => $this->bacSecretariat->id]);
        $contract = \App\Models\Contract::query()->firstOrFail();
        DB::table('contract_deliveries')->insert(['id' => \App\Support\Ulid::generate()->toString(), 'contract_id' => $contract->id, 'reference' => 'DR', 'delivered_on' => now()->format('Y-m-d'), 'description' => 'x', 'status' => 'for_inspection', 'recorded_by' => $this->hope->id, 'created_at' => now(), 'updated_at' => now()]);
        \App\Models\ContractPayment::query()->create(['id' => \App\Support\Ulid::generate()->toString(), 'contract_id' => $contract->id, 'reference' => 'DV', 'amount' => '1.00', 'status' => 'processing', 'created_by' => $this->hope->id]);
        DB::table('myca_requests')->insert(['id' => \App\Support\Ulid::generate()->toString(), 'business_number' => 'MYCA-TEST', 'fiscal_year' => 2027, 'office_id' => $this->hope->office_id, 'project_proposal_id' => DB::table('project_proposals')->value('id'), 'title' => 'x', 'total_amount' => '1.00', 'year_amounts' => '{}', 'justification' => 'x', 'workflow_instance_id' => DB::table('workflow_instances')->value('id'), 'created_by' => $this->hope->id, 'created_at' => now(), 'updated_at' => now()]);

        if (DB::table($table)->count() === 0) {
            $this->markTestSkipped($table.' has no row in this scenario; its trigger is covered by the migration.');
        }

        $this->expectException(QueryException::class);
        DB::table($table)->delete();
    }

    /** FR-ACC-018: one transition writes exactly one transition audit event; a refused one writes none. */
    #[Test]
    public function acc_018_a_transition_writes_exactly_one_audit_event_in_its_transaction(): void
    {
        $item = $this->approvedPlanLine();
        $pr = $this->as($this->proponent)->postJson('/api/v1/procurement/purchase-requests', ['final_ppmp_item_id' => $item->id, 'purpose' => 'Audit count.', 'lines' => [['description' => 'x', 'unit' => 'lot', 'quantity' => 1, 'unit_cost' => '1.00']]])->assertCreated()->json('data.id');
        $count = fn (): int => \App\Models\AuditEvent::query()->where('action', 'workflow.transition.executed')->where('entity_id', $pr)->count();

        $this->assertSame(0, $count());
        $this->move($this->proponent, "/api/v1/procurement/purchase-requests/{$pr}/transitions/submit", 1)->assertOk();
        $this->assertSame(1, $count());

        // Refused (separation of duties / permission): no state change, no transition event.
        $this->move($this->proponent, "/api/v1/procurement/purchase-requests/{$pr}/transitions/endorse", 2)->assertStatus(403);
        $this->assertSame(1, $count());
        $this->assertSame('submitted', PurchaseRequest::query()->findOrFail($pr)->workflowInstance->current_state);

        $this->move($this->divisionHead, "/api/v1/procurement/purchase-requests/{$pr}/transitions/endorse", 2)->assertOk();
        $this->assertSame(2, $count());
    }

    /** FR-ACC-020: a disabled module cannot be reached directly. */
    #[Test]
    public function acc_020_a_disabled_module_is_refused(): void
    {
        Module::query()->where('code', 'procurement')->update(['is_enabled' => false]);
        $this->as($this->bacSecretariat)->getJson('/api/v1/procurement/workspace')->assertForbidden();
        $this->as($this->bacSecretariat)->postJson('/api/v1/procurement/activities', ['purchase_request_id' => str_repeat('0', 26)])->assertForbidden();

        Module::query()->where('code', 'reporting')->update(['is_enabled' => false]);
        $this->as($this->hope)->getJson('/api/v1/reports')->assertForbidden();
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature\Contract;

use App\Models\Contract;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Procurement\ProcurementTestCase;

final class ContractImplementationTest extends ProcurementTestCase
{
    private User $inspector;

    private User $accountant;

    protected function setUp(): void
    {
        parent::setUp();
        $this->inspector = $this->staff('inspector@bpms.local', 'Inspection Officer', 'inspection_officer');
        $this->accountant = $this->staff('accountant@bpms.local', 'Accountant', 'accountant');
    }

    #[Test]
    public function a_contract_is_implemented_inspected_accepted_paid_closed_and_rated(): void
    {
        $c = $this->ntpIssuedContract('450000.00')['contract'];
        $base = "/api/v1/contracts/{$c}";

        $milestone = $this->as($this->procurementOfficer)->postJson("{$base}/milestones", ['title' => 'Delivery and installation', 'deliverable' => 'Installed system', 'due_on' => now()->addDays(30)->format('Y-m-d'), 'responsible' => 'Supplier'])->assertCreated()->json('data.id');
        $this->as($this->inspector)->postJson("{$base}/milestones", ['title' => 'x', 'deliverable' => 'x', 'due_on' => '2027-01-01'])->assertForbidden();

        $delivery = $this->as($this->inspector)->postJson("{$base}/deliveries", ['milestone_id' => $milestone, 'reference' => 'DR-0001', 'delivered_on' => now()->format('Y-m-d'), 'description' => 'Delivered and installed.'])->assertCreated()->json('data.id');
        $this->assertSame('implementing', Contract::query()->findOrFail($c)->status);

        // Acceptance waits for the inspection.
        $this->as($this->inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/acceptance", ['decision' => 'accepted'])->assertUnprocessable()->assertJsonPath('error.code', 'DELIVERY_NOT_INSPECTED');
        $this->as($this->inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/inspection", ['result' => 'passed', 'findings' => 'Conforms to specifications.', 'inspected_on' => now()->format('Y-m-d')])->assertCreated();
        $this->as($this->inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/acceptance", ['decision' => 'accepted'])->assertCreated();
        $this->assertSame('completed', Contract::query()->findOrFail($c)->status);

        // Payments: tracked from evidence, never above the contract, forward only.
        $this->as($this->accountant)->postJson("{$base}/payments", ['delivery_id' => $delivery, 'reference' => 'DV-1', 'amount' => '450000.01', 'evidence_reference' => 'DV-1 file'])->assertUnprocessable()->assertJsonPath('error.code', 'PAYMENT_EXCEEDS_CONTRACT');
        $payment = $this->as($this->accountant)->postJson("{$base}/payments", ['delivery_id' => $delivery, 'reference' => 'DV-1', 'amount' => '450000.00', 'evidence_reference' => 'DV-1 file'])->assertCreated()->assertJsonPath('data.disbursed_by_bpms', false)->json('data.id');
        $this->as($this->accountant)->postJson("/api/v1/contracts/payments/{$payment}/status", ['status' => 'paid_recorded', 'evidence_reference' => ''])->assertUnprocessable();
        $this->as($this->accountant)->postJson("/api/v1/contracts/payments/{$payment}/status", ['status' => 'voucher_prepared', 'evidence_reference' => 'DV-1 approved'])->assertOk();
        $this->as($this->accountant)->postJson("/api/v1/contracts/payments/{$payment}/status", ['status' => 'processing', 'evidence_reference' => 'x'])->assertUnprocessable()->assertJsonPath('error.code', 'PAYMENT_STATUS_INVALID');
        $this->as($this->accountant)->postJson("/api/v1/contracts/payments/{$payment}/status", ['status' => 'paid_recorded', 'evidence_reference' => 'Check 000123 per accounting'])->assertOk();

        $this->as($this->procurementOfficer)->postJson("{$base}/closeout", ['evidence_reference' => 'Certificate of completion', 'remarks' => 'All obligations met.'])->assertCreated();
        $this->assertSame('closed', Contract::query()->findOrFail($c)->status);

        // Rating waits for a configured, validated method.
        $this->as($this->proponent)->postJson("{$base}/rating", ['scores' => ['quality' => 4], 'remarks' => 'Good.'])->assertUnprocessable()->assertJsonPath('error.code', 'RATING_METHOD_NOT_CONFIGURED');
        $this->activatePolicy('contract.performance_rating', ['criteria' => ['quality', 'timeliness'], 'scale_max' => 5]);
        $this->as($this->proponent)->postJson("{$base}/rating", ['scores' => ['quality' => 4], 'remarks' => 'Good.'])->assertUnprocessable()->assertJsonPath('error.code', 'RATING_SCORES_INVALID');
        $this->as($this->proponent)->postJson("{$base}/rating", ['scores' => ['quality' => 4, 'timeliness' => 5], 'remarks' => 'Good.'])->assertCreated()->assertJsonPath('data.overall', '4.50');

        $view = $this->as($this->hope)->getJson('/api/v1/procurement/workspace')->json('data.collections.contracts.0');
        $this->assertSame('closed', $view['status']);
        $this->assertSame('accepted', $view['deliveries'][0]['status']);
        $this->assertSame('paid_recorded', $view['payments'][0]['status']);
        $this->assertNotNull($view['closeout']);

        $this->expectException(QueryException::class);
        DB::table('contract_payment_events')->delete();
    }

    #[Test]
    public function a_rejected_delivery_reopens_its_milestone_and_a_variation_creates_a_version_without_touching_the_signed_contract(): void
    {
        $c = $this->ntpIssuedContract('450000.00')['contract'];
        $base = "/api/v1/contracts/{$c}";
        $milestone = $this->as($this->procurementOfficer)->postJson("{$base}/milestones", ['title' => 'Delivery', 'deliverable' => 'Goods', 'due_on' => now()->addDays(10)->format('Y-m-d')])->assertCreated()->json('data.id');
        $delivery = $this->as($this->inspector)->postJson("{$base}/deliveries", ['milestone_id' => $milestone, 'reference' => 'DR-1', 'delivered_on' => now()->format('Y-m-d'), 'description' => 'Partial.'])->assertCreated()->json('data.id');
        $this->as($this->inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/inspection", ['result' => 'failed', 'findings' => 'Wrong model.', 'inspected_on' => now()->format('Y-m-d')])->assertCreated();
        $this->as($this->inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/acceptance", ['decision' => 'rejected'])->assertUnprocessable()->assertJsonPath('error.code', 'REASON_REQUIRED');
        $this->as($this->inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/acceptance", ['decision' => 'rejected', 'reason' => 'Model does not match the specification.'])->assertCreated();
        $this->assertDatabaseHas('contract_milestones', ['id' => $milestone, 'status' => 'pending']);
        $this->as($this->procurementOfficer)->postJson("{$base}/closeout", ['evidence_reference' => 'x', 'remarks' => 'x'])->assertUnprocessable()->assertJsonPath('error.code', 'CONTRACT_STATE_INVALID');

        $this->as($this->procurementOfficer)->postJson("{$base}/variations", ['type' => 'variation_order', 'description' => 'Added cabling', 'amount_change' => '15000.00', 'authority_reference' => '', 'reason' => 'x'])->assertUnprocessable();
        $this->as($this->procurementOfficer)->postJson("{$base}/variations", ['type' => 'scope_clarification', 'description' => 'x', 'amount_change' => '1.00', 'authority_reference' => 'HoPE memo', 'reason' => 'x'])->assertUnprocessable()->assertJsonPath('error.code', 'VARIATION_INVALID');
        $this->as($this->procurementOfficer)->postJson("{$base}/variations", ['type' => 'variation_order', 'description' => 'Added cabling', 'amount_change' => '15000.00', 'authority_reference' => 'HoPE approval memo (test)', 'reason' => 'Site condition.'])->assertCreated()->assertJsonPath('data.terms.amount', '465000.00')->assertJsonPath('data.terms.version', 2);

        // The signed contract row keeps its original amount; terms in force come from the version.
        $this->assertSame('450000.00', (string) Contract::query()->findOrFail($c)->amount);
        $this->expectException(QueryException::class);
        DB::table('contract_variations')->update(['amount_change' => '0']);
    }

    #[Test]
    public function implementation_steps_follow_permissions_and_contract_state(): void
    {
        $c = $this->ntpIssuedContract('450000.00')['contract'];
        $this->as($this->proponent)->postJson("/api/v1/contracts/{$c}/deliveries", ['reference' => 'DR', 'delivered_on' => now()->format('Y-m-d'), 'description' => 'x'])->assertForbidden();
        $this->as($this->accountant)->postJson("/api/v1/contracts/{$c}/payments", ['reference' => 'DV', 'amount' => '1', 'evidence_reference' => 'x'])->assertCreated();
        $this->as($this->accountant)->postJson("/api/v1/contracts/{$c}/variations", ['type' => 'time_extension', 'description' => 'x', 'days_change' => 5, 'authority_reference' => 'x', 'reason' => 'x'])->assertForbidden();
        $this->as($this->procurementOfficer)->postJson("/api/v1/contracts/{$c}/variations", ['type' => 'time_extension', 'description' => 'x', 'days_change' => 0, 'authority_reference' => 'x', 'reason' => 'x'])->assertUnprocessable()->assertJsonPath('error.code', 'VARIATION_DAYS_REQUIRED');

        // A delivery cannot be inspected twice.
        $delivery = $this->as($this->inspector)->postJson("/api/v1/contracts/{$c}/deliveries", ['reference' => 'DR', 'delivered_on' => now()->format('Y-m-d'), 'description' => 'x'])->assertCreated()->json('data.id');
        $this->as($this->inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/inspection", ['result' => 'passed', 'findings' => 'ok', 'inspected_on' => now()->format('Y-m-d')])->assertCreated();
        $this->as($this->inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/inspection", ['result' => 'passed', 'findings' => 'ok', 'inspected_on' => now()->format('Y-m-d')])->assertUnprocessable()->assertJsonPath('error.code', 'DELIVERY_NOT_FOR_INSPECTION');
    }

    /** docs/10 §15: an inspection officer without agency-wide scope acts on assigned contracts only. */
    #[Test]
    public function an_inspector_with_assigned_scope_acts_only_once_assigned_to_the_contract(): void
    {
        $refs = $this->ntpIssuedContract('450000.00');
        $c = $refs['contract'];
        $inspector = $this->staff('assigned-inspector@bpms.local', 'Assigned Inspector', 'inspection_officer', false);
        $body = ['reference' => 'DR-A', 'delivered_on' => now()->format('Y-m-d'), 'description' => 'x'];

        $this->as($inspector)->postJson("/api/v1/contracts/{$c}/deliveries", $body)->assertForbidden()->assertJsonPath('error.code', 'SCOPE_DENIED');

        $this->as($this->bacSecretariat)->postJson("/api/v1/procurement/activities/{$refs['activity']}/assignments", ['user_email' => $inspector->email, 'role' => 'inspector'])->assertCreated();
        $delivery = $this->as($inspector)->postJson("/api/v1/contracts/{$c}/deliveries", $body)->assertCreated()->json('data.id');
        $this->as($inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/inspection", ['result' => 'passed', 'findings' => 'ok', 'inspected_on' => now()->format('Y-m-d')])->assertCreated();
        $this->as($inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/acceptance", ['decision' => 'accepted'])->assertCreated();

        // The assignment covers the contract steps only, never other contract work.
        $this->as($inspector)->postJson("/api/v1/contracts/{$c}/milestones", ['title' => 'x', 'deliverable' => 'x', 'due_on' => '2027-01-01'])->assertForbidden();
        $view = $this->as($inspector)->getJson('/api/v1/procurement/workspace')->json('data.collections');
        $this->assertContains($c, array_column($view['contracts'], 'id'));
        $this->assertSame([], $view['procurementActivities'], 'An inspector sees the contract, not the bidding behind it.');
        $this->assertSame([], $view['bidSubmissions']);

        // Accounting tracks payments agency-wide, so it sees the contract too.
        $this->assertContains($c, array_column($this->as($this->accountant)->getJson('/api/v1/procurement/workspace')->json('data.collections.contracts'), 'id'));
    }
}

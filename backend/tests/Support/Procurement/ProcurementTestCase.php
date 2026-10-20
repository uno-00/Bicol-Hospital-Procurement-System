<?php

declare(strict_types=1);

namespace Tests\Support\Procurement;

use App\Domain\Identity\AuthStatus;
use App\Domain\Identity\OfficeScopeType;
use App\Models\FinalPpmpItem;
use App\Models\Office;
use App\Models\ReferenceList;
use App\Models\ReferenceListItem;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\SupplierAccount;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Tests\Support\Planning\PlanningTestCase;

/**
 * Phase 3 test base: a locked Final APP with an approved Final PPMP line,
 * staff for each Phase 3 role, and stand-ins for the reference data that
 * BRHMC has not decided. The values configured here are test inputs, not a
 * claim about what BRHMC will decide.
 */
abstract class ProcurementTestCase extends PlanningTestCase
{
    protected User $procurementOfficer;

    protected User $bacChair;

    protected User $bacMember;

    protected User $twg;

    protected User $legal;

    protected function setUp(): void
    {
        parent::setUp();
        config(['bidding.key_custody' => 'local_test']);
        \Illuminate\Support\Facades\Mail::fake();
        $this->app->forgetInstance(\App\Domain\Bidding\SealedBidVault::class);

        $this->procurementOfficer = $this->staff('procurement@bpms.local', 'Procurement Officer', 'procurement_officer');
        $this->bacChair = $this->staff('bacchair@bpms.local', 'BAC Chairperson', 'bac_chair');
        $this->bacMember = $this->staff('bacmember@bpms.local', 'BAC Member', 'bac_member');
        // Own office only: the TWG acts through its assignment to the activity.
        $this->twg = $this->staff('twg@bpms.local', 'TWG Evaluator', 'twg_evaluator', false);
        $this->legal = $this->staff('legal@bpms.local', 'Legal Officer', 'legal_officer');
    }

    protected function as(User $user): static
    {
        $this->actingAs($user, 'internal');

        return $this;
    }

    protected function move(User $user, string $path, int $version, array $body = []): TestResponse
    {
        return $this->as($user)->postJson($path, $body, ['If-Match' => '"'.$version.'"']);
    }

    protected function staff(string $email, string $name, string $roleCode, bool $agencyWide = true): User
    {
        $user = User::query()->create(['email' => $email, 'name' => $name, 'password' => Hash::make('password'), 'office_id' => Office::query()->whereNull('parent_id')->value('id'), 'auth_status' => AuthStatus::Active]);
        UserRole::query()->create(['user_id' => $user->id, 'role_id' => Role::query()->where('code', $roleCode)->value('id'), 'effective_from' => '2026-01-01']);
        UserOfficeScope::query()->create($agencyWide
            ? ['user_id' => $user->id, 'scope_type' => OfficeScopeType::AgencyWide->value, 'office_id' => null, 'effective_from' => '2026-01-01']
            : ['user_id' => $user->id, 'scope_type' => OfficeScopeType::OwnOffice->value, 'office_id' => $user->office_id, 'effective_from' => '2026-01-01']);

        return $user;
    }

    /** Locked Final APP whose division has an approved Final PPMP; returns the line a PR is raised from. */
    protected function approvedPlanLine(string $allocation = '2000000.00'): FinalPpmpItem
    {
        $this->prepareLockedApp();

        $fund = $this->as($this->planningOfficer)->postJson('/api/v1/budget/funds', [
            'fiscal_year' => 2027, 'title' => 'GAA 2027 — MOOE', 'source' => 'General Appropriations Act', 'classification' => 'Current appropriation',
            'class_code' => 'MOOE', 'legal_basis' => 'GAA FY 2027', 'allotment_ref' => 'SARO-2027-0001', 'amount' => '5000000.00',
        ])->assertCreated()->json('data.id');
        $this->postJson("/api/v1/budget/funds/{$fund}/record", [], ['If-Match' => '"1"'])->assertOk();

        $alloc = $this->as($this->planningOfficer)->postJson('/api/v1/budget/allocations', [
            'fiscal_year' => 2027, 'office_code' => 'MED-SVC', 'title' => 'FY 2027 annual allocation', 'lines' => [['fund_id' => $fund, 'amount' => $allocation]],
        ])->assertCreated()->json('data.id');
        $this->move($this->planningOfficer, "/api/v1/budget/allocations/{$alloc}/transitions/submit", 1)->assertOk();
        $this->move($this->budgetOfficer, "/api/v1/budget/allocations/{$alloc}/transitions/confirm", 2)->assertOk();

        $ppmp = $this->as($this->divisionHead)->postJson('/api/v1/budget/final-ppmps', ['fiscal_year' => 2027, 'office_code' => 'MED-SVC'])->assertCreated()->json('data.id');
        $this->move($this->divisionHead, "/api/v1/budget/final-ppmps/{$ppmp}/transitions/submit", 1)->assertOk();
        $this->move($this->budgetOfficer, "/api/v1/budget/final-ppmps/{$ppmp}/transitions/approve", 2)->assertOk();

        $app = $this->as($this->bacSecretariat)->postJson('/api/v1/budget/final-apps', ['fiscal_year' => 2027])->assertCreated()->json('data.id');
        $this->move($this->bacSecretariat, "/api/v1/budget/final-apps/{$app}/transitions/submit", 1)->assertOk();
        $this->move($this->hope, "/api/v1/budget/final-apps/{$app}/transitions/approve", 2)->assertOk();
        $this->move($this->bacSecretariat, "/api/v1/budget/final-apps/{$app}/transitions/lock", 3)->assertOk();

        return FinalPpmpItem::query()->where('final_ppmp_id', $ppmp)->orderBy('line_number')->firstOrFail();
    }

    /** @return array{id: string, version: int} */
    protected function approvedPurchaseRequest(FinalPpmpItem $item, string $unitCost = '500000.00'): array
    {
        $pr = $this->as($this->proponent)->postJson('/api/v1/procurement/purchase-requests', [
            'final_ppmp_item_id' => $item->id,
            'purpose' => 'Replacement of the laboratory analyser.',
            'lines' => [['description' => 'Chemistry analyser', 'specification' => 'Fully automated, 400 tests per hour', 'unit' => 'unit', 'quantity' => 1, 'unit_cost' => $unitCost]],
        ])->assertCreated();
        $id = $pr->json('data.id');

        $this->move($this->proponent, "/api/v1/procurement/purchase-requests/{$id}/transitions/submit", 1)->assertOk();
        $this->move($this->divisionHead, "/api/v1/procurement/purchase-requests/{$id}/transitions/endorse", 2)->assertOk();
        $this->move($this->procurementOfficer, "/api/v1/procurement/purchase-requests/{$id}/transitions/approve", 3)->assertOk();

        return ['id' => $id, 'version' => 4];
    }

    /** CAF issued and activity opened; returns the activity id and its workflow version. */
    protected function activityWithCaf(string $prId): array
    {
        $this->app->instance(\App\Application\Identity\StepUp\StepUpAuthProvider::class, new \Tests\Support\Identity\VerifiedStepUpAuthProvider);
        $caf = $this->as($this->budgetOfficer)->postJson("/api/v1/budget/purchase-requests/{$prId}/caf", ['object_of_expenditure' => '5-02-03-070 Drugs and medicines'])->assertCreated()->json('data.id');
        $this->as($this->budgetOfficer)->postJson("/api/v1/budget/cafs/{$caf}/issue", [], ['If-Match' => '"1"'])->assertOk();
        $activity = $this->as($this->bacSecretariat)->postJson('/api/v1/procurement/activities', ['purchase_request_id' => $prId])->assertCreated();

        return ['id' => $activity->json('data.id'), 'version' => 1, 'caf' => $caf];
    }

    protected function referenceList(string $code, array $items): void
    {
        $list = ReferenceList::query()->firstOrCreate(['code' => $code], ['name' => $code, 'status' => 'active']);

        foreach ($items as $itemCode => $label) {
            ReferenceListItem::query()->create(['reference_list_id' => $list->id, 'code' => $itemCode, 'label' => $label, 'effective_from' => '2026-01-01']);
        }
    }

    /** Test stand-ins for undecided reference data and rules. */
    protected function configureProcurementRules(): void
    {
        $this->referenceList('procurement.modes', ['competitive_bidding' => 'Competitive Bidding (test entry)', 'shopping' => 'Shopping (test entry)']);
        $this->referenceList('supplier.required_documents', ['business_permit' => 'Business permit (test entry)', 'tax_clearance' => 'Tax clearance (test entry)']);
        $this->activatePolicy('bidding.opening_quorum', ['min_members_present' => 2, 'min_observers' => 1]);
        $this->activatePolicy('bidding.opening_video', ['required_before_opening' => true]);
        $this->activatePolicy('bidding.evaluation_method', ['description' => 'Test configuration']);
        $this->activatePolicy('contract.signature_ladder', ['steps' => ['supplier', 'hope']]);
    }

    /** An approved, eligible supplier with valid documents, signed in on the supplier guard. */
    /** The code in the latest account email sent to this address (mail is faked in tests). */
    protected function mailedToken(string $email): string
    {
        $mail = \Illuminate\Support\Facades\Mail::sent(\App\Mail\SupplierAccountMail::class, fn ($m) => $m->hasTo($email))->last();
        $this->assertNotNull($mail, 'No account email was sent to '.$email);

        return $mail->token;
    }

    protected function eligibleSupplier(string $name, string $email): SupplierAccount
    {
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/supplier/register', [
            'legal_name' => $name, 'tin' => '123-456-789-000', 'organization_type' => 'Corporation', 'address' => 'Legazpi City',
            'contact_name' => 'Contact Person', 'email' => $email, 'password' => 'a-long-test-password',
        ])->assertCreated();
        $account = SupplierAccount::query()->where('email', $email)->firstOrFail();
        $this->postJson('/api/v1/supplier/email/verify', ['token' => $this->mailedToken($email)])->assertOk();

        $this->actingAs($account->fresh(), 'supplier');

        foreach (['business_permit', 'tax_clearance'] as $type) {
            $this->post('/api/v1/supplier/documents', ['document_type' => $type, 'file' => $this->pdfFile($type.'.pdf'), 'valid_until' => '2027-12-31'], ['Accept' => 'application/json'])->assertCreated();
        }

        $this->postJson('/api/v1/supplier/registration/submit')->assertOk();
        $supplier = Supplier::query()->findOrFail($account->supplier_id);

        foreach ($supplier->documents as $document) {
            $this->as($this->bacSecretariat)->postJson("/api/v1/suppliers/documents/{$document->id}/validation", ['decision' => 'valid'])->assertOk();
        }

        $this->as($this->bacSecretariat)->postJson("/api/v1/suppliers/{$supplier->id}/registration-decision", ['decision' => 'approve'], ['If-Match' => '"'.$supplier->fresh()->record_version.'"'])->assertOk();

        return $account->fresh();
    }

    /** BAC with the chair and member, for the opening quorum. */
    protected function seatBac(): void
    {
        $committee = $this->as($this->bacSecretariat)->postJson('/api/v1/bac/committees', ['kind' => 'bac', 'name' => 'BRHMC Bids and Awards Committee', 'basis' => 'Office Order (test)', 'effective_from' => '2026-01-01'])->assertCreated()->json('data.id');
        $this->postJson("/api/v1/bac/committees/{$committee}/members", ['user_email' => $this->bacChair->email, 'member_role' => 'chairperson', 'effective_from' => '2026-01-01'])->assertCreated();
        $this->postJson("/api/v1/bac/committees/{$committee}/members", ['user_email' => $this->bacMember->email, 'member_role' => 'member', 'effective_from' => '2026-01-01'])->assertCreated();
    }

    /**
     * One procurement taken through every Phase 3 step with a single bidder,
     * to the Notice to Proceed. For the Phase 4 to 6 tests that start there.
     *
     * @return array{activity: string, contract: string, supplier: SupplierAccount, award: string, committee: string}
     */
    protected function ntpIssuedContract(string $amount = '450000.00'): array
    {
        $item = $this->approvedPlanLine();
        $this->configureProcurementRules();
        $this->seatBac();
        $committee = \App\Models\BacCommittee::query()->latest('created_at')->value('id');
        $pr = $this->approvedPurchaseRequest($item, (string) $item->amount);
        $activity = $this->activityWithCaf($pr['id'])['id'];
        $base = "/api/v1/procurement/activities/{$activity}";

        $this->move($this->bacSecretariat, "{$base}/transitions/request_mode", 1)->assertOk();
        $this->as($this->bacChair)->postJson("{$base}/mode-decision", ['mode_code' => 'competitive_bidding', 'justification' => 'Test.'], ['If-Match' => '"2"'])->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/approve_mode", 2)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open", 3)->assertOk();
        $deadline = now()->addDay()->startOfMinute();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'deadline', 'label' => 'Deadline', 'planned_at' => $deadline->toIso8601String()])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("{$base}/calendar", ['type' => 'opening', 'label' => 'Opening', 'planned_at' => $deadline->copy()->addHour()->toIso8601String()])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("{$base}/postings", ['channel' => 'philgeps', 'reference' => 'TEST-1', 'posted_on' => now()->format('Y-m-d')])->assertCreated();
        $this->move($this->bacSecretariat, "{$base}/transitions/post", 4)->assertOk();
        $this->move($this->bacSecretariat, "{$base}/transitions/open_intake", 5)->assertOk();

        $supplier = $this->eligibleSupplier('Sole Bidder Corp.', 'sole@example.test');
        $this->app['auth']->forgetGuards();
        $this->actingAs($supplier, 'supplier');
        $this->postJson("/api/v1/supplier/opportunities/{$activity}/join")->assertCreated();
        $bid = $this->post("/api/v1/supplier/opportunities/{$activity}/bids", ['amount' => $amount], ['Accept' => 'application/json'])->assertCreated()->json('data.id');

        $this->travelTo($deadline->copy()->addMinutes(5));
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/close-intake")->assertOk();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/attendance", ['user_email' => $this->bacChair->email, 'present' => true])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/attendance", ['user_email' => $this->bacMember->email, 'present' => true])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/observers", ['name' => 'Observer', 'organization' => 'CSO (test)', 'kind' => 'cso'])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/video", ['reference' => 'video://test'])->assertOk();
        $this->move($this->bacChair, "{$base}/transitions/open_bids", 6)->assertOk();
        $this->as($this->bacSecretariat)->postJson("{$base}/assignments", ['user_email' => $this->twg->email, 'role' => 'twg_lead'])->assertCreated();
        $this->move($this->bacSecretariat, "{$base}/transitions/start_evaluation", 7)->assertOk();
        $path = "/api/v1/bidding/activities/{$activity}/submissions/{$bid}/evaluation";
        $this->as($this->bacSecretariat)->postJson($path, ['kind' => 'completeness', 'result' => 'complete'])->assertCreated();
        $this->as($this->bacChair)->postJson($path, ['kind' => 'eligibility', 'result' => 'eligible'])->assertCreated();
        $this->as($this->twg)->postJson($path, ['kind' => 'technical', 'result' => 'pass'])->assertCreated();
        $this->as($this->twg)->postJson($path, ['kind' => 'financial', 'result' => 'pass', 'data' => ['calculated_amount' => $amount]])->assertCreated();
        $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/abstract")->assertCreated();
        $this->as($this->bacChair)->postJson("/api/v1/bidding/activities/{$activity}/ranking", ['submission_ids' => [$bid]])->assertCreated();
        $this->move($this->bacChair, "{$base}/transitions/rank", 8)->assertOk();
        $postQual = \App\Models\PostQualification::query()->where('bid_submission_id', $bid)->firstOrFail()->id;
        $this->as($this->twg)->postJson("/api/v1/bidding/post-qualifications/{$postQual}/findings", ['findings' => ['legal' => 'pass']])->assertOk();
        $this->as($this->bacChair)->postJson("/api/v1/bidding/post-qualifications/{$postQual}/decision", ['decision' => 'pass'])->assertOk();
        $award = $this->as($this->bacSecretariat)->postJson("/api/v1/bidding/activities/{$activity}/resolution", ['resolution_number' => 'RES-TEST', 'resolution_date' => now()->format('Y-m-d'), 'summary' => 'Recommending award.'])->assertCreated()->json('data.id');
        $this->move($this->bacSecretariat, "{$base}/transitions/recommend", 9)->assertOk();
        $this->as($this->legal)->postJson("/api/v1/bidding/awards/{$award}/conflict-check", ['items' => [['item' => 'Relationships (test)', 'answer' => 'clear']]])->assertOk();
        $this->move($this->hope, "{$base}/transitions/approve_award", 10)->assertOk();
        $this->move($this->hope, "{$base}/transitions/issue_noa", 11, ['override_reason' => 'EPA confirmed (test).'])->assertOk();
        $contract = $this->as($this->procurementOfficer)->postJson("/api/v1/contracts/from-activity/{$activity}", ['terms' => 'Test terms.'])->assertCreated()->json('data.id');
        $this->as($this->legal)->postJson("/api/v1/contracts/{$contract}/legal-review", ['remarks' => 'In order.'])->assertOk();
        $this->as($this->hope)->postJson("/api/v1/contracts/{$contract}/signatures", ['signatory_role' => 'supplier', 'signatory_name' => 'Supplier rep'])->assertOk();
        $this->as($this->hope)->postJson("/api/v1/contracts/{$contract}/signatures", ['signatory_role' => 'hope', 'signatory_name' => 'HoPE'])->assertOk();
        $this->as($this->procurementOfficer)->postJson("/api/v1/contracts/{$contract}/performance-security", ['form' => 'Surety bond', 'amount' => '1.00', 'reference' => 'SB-1'])->assertCreated();
        $this->as($this->procurementOfficer)->postJson("/api/v1/contracts/{$contract}/performance-security/validate")->assertOk();
        $this->move($this->hope, "{$base}/transitions/issue_ntp", 13)->assertOk();

        return ['activity' => $activity, 'contract' => $contract, 'supplier' => $supplier, 'award' => $award, 'committee' => (string) $committee];
    }
}

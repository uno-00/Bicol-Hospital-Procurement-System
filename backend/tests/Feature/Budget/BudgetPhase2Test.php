<?php

declare(strict_types=1);

namespace Tests\Feature\Budget;

use App\Models\FundLedgerEntry;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class BudgetPhase2Test extends PlanningTestCase
{
    private function as(\App\Models\User $user): static
    {
        $this->actingAs($user, 'internal');

        return $this;
    }

    private function recordedFund(string $class = 'MOOE', string $amount = '5000000.00'): string
    {
        $fund = $this->as($this->planningOfficer)->postJson('/api/v1/budget/funds', [
            'fiscal_year' => 2027,
            'title' => 'GAA 2027 — '.$class,
            'source' => 'General Appropriations Act',
            'classification' => 'Current appropriation',
            'class_code' => $class,
            'legal_basis' => 'RA 12116 (GAA FY 2027)',
            'allotment_ref' => 'SARO-2027-0001',
            'amount' => $amount,
        ])->assertCreated();

        $this->postJson('/api/v1/budget/funds/'.$fund->json('data.id').'/record', [], ['If-Match' => '"1"'])->assertOk();

        return $fund->json('data.id');
    }

    /** @param  list<array{fund_id: string, amount: string}>  $lines */
    private function allocation(array $lines, string $office = 'MED-SVC'): TestResponse
    {
        return $this->as($this->planningOfficer)->postJson('/api/v1/budget/allocations', [
            'fiscal_year' => 2027,
            'office_code' => $office,
            'title' => 'FY 2027 annual allocation',
            'lines' => $lines,
        ]);
    }

    private function move(\App\Models\User $user, string $path, int $version, array $body = []): TestResponse
    {
        return $this->as($user)->postJson($path, $body, ['If-Match' => '"'.$version.'"']);
    }

    /** Submits and confirms an allocation. */
    private function confirmedAllocation(array $lines): string
    {
        $allocation = $this->allocation($lines)->assertCreated();
        $id = $allocation->json('data.id');
        $this->move($this->planningOfficer, "/api/v1/budget/allocations/{$id}/transitions/submit", 1)->assertOk();
        $this->move($this->budgetOfficer, "/api/v1/budget/allocations/{$id}/transitions/confirm", 2)->assertOk();

        return $id;
    }

    #[Test]
    public function a_fund_is_recorded_only_with_its_legal_basis_and_cannot_be_amended_after_allocation(): void
    {
        $draft = $this->as($this->planningOfficer)->postJson('/api/v1/budget/funds', [
            'fiscal_year' => 2027, 'title' => 'GAA 2027 — MOOE', 'source' => 'GAA', 'classification' => 'Current', 'class_code' => 'MOOE', 'amount' => '1000000.00', 'awaiting_enactment' => true,
        ])->assertCreated()->assertJsonPath('data.record_version', 1);

        $this->postJson('/api/v1/budget/funds/'.$draft->json('data.id').'/record', [], ['If-Match' => '"1"'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'FUND_NOT_RECORDABLE');

        $fund = $this->recordedFund();
        $this->confirmedAllocation([['fund_id' => $fund, 'amount' => '1000000.00']]);

        $this->as($this->planningOfficer)->patchJson('/api/v1/budget/funds/'.$fund, ['amount' => '9000000.00'], ['If-Match' => '"2"'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'FUND_ALREADY_ALLOCATED');

        $this->as($this->budgetOfficer)->postJson('/api/v1/budget/funds', ['fiscal_year' => 2027, 'title' => 'X', 'source' => 'X', 'classification' => 'X', 'class_code' => 'MOOE', 'amount' => '1.00'])
            ->assertForbidden();
    }

    #[Test]
    public function confirming_an_allocation_writes_ledger_entries_and_never_exceeds_the_fund(): void
    {
        $fund = $this->recordedFund('MOOE', '1000000.00');

        $first = $this->allocation([['fund_id' => $fund, 'amount' => '600000.00']])->assertCreated()->json('data.id');
        $second = $this->allocation([['fund_id' => $fund, 'amount' => '600000.00']])->assertCreated()->json('data.id');

        // Each fits on its own, so both can be submitted.
        $this->move($this->planningOfficer, "/api/v1/budget/allocations/{$first}/transitions/submit", 1)->assertOk();
        $this->move($this->planningOfficer, "/api/v1/budget/allocations/{$second}/transitions/submit", 1)->assertOk();

        $this->move($this->planningOfficer, "/api/v1/budget/allocations/{$first}/transitions/confirm", 2)
            ->assertForbidden();

        $this->move($this->budgetOfficer, "/api/v1/budget/allocations/{$first}/transitions/confirm", 2)->assertOk();

        // Only 400,000 is left, so the second cannot be confirmed.
        $this->move($this->budgetOfficer, "/api/v1/budget/allocations/{$second}/transitions/confirm", 2)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'GATE_BLOCKED');

        $entries = FundLedgerEntry::query()->where('fund_id', $fund)->get();
        $this->assertCount(1, $entries);
        $this->assertSame('600000.00', (string) $entries[0]->amount);
        $this->assertSame('1000000.00', (string) $entries[0]->fund_unallocated_before);

        $this->expectException(QueryException::class);
        DB::table('fund_ledger_entries')->where('fund_id', $fund)->update(['amount' => '1.00']);
    }

    #[Test]
    public function a_revised_allocation_posts_the_difference_and_keeps_the_old_amounts_until_confirmed(): void
    {
        $fund = $this->recordedFund('MOOE', '1000000.00');
        $id = $this->confirmedAllocation([['fund_id' => $fund, 'amount' => '500000.00']]);

        $this->move($this->budgetOfficer, "/api/v1/budget/allocations/{$id}/transitions/revise", 3)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'REASON_REQUIRED');

        $this->move($this->budgetOfficer, "/api/v1/budget/allocations/{$id}/transitions/revise", 3, ['reason' => 'Augmentation for new wards.'])->assertOk();

        $this->as($this->planningOfficer)->patchJson("/api/v1/budget/allocations/{$id}", ['lines' => [['fund_id' => $fund, 'amount' => '700000.00']]], ['If-Match' => '"2"'])->assertOk();

        $this->as($this->budgetOfficer)->getJson('/api/v1/budget/workspace')
            ->assertOk()
            ->assertJsonPath('data.collections.allocations.0.status', 'revision')
            ->assertJsonPath('data.collections.allocations.0.confirmedAmount', '500000.00')
            ->assertJsonPath('data.collections.allocations.0.amount', '700000.00');

        $this->move($this->planningOfficer, "/api/v1/budget/allocations/{$id}/transitions/resubmit", 4)->assertOk();
        $this->move($this->budgetOfficer, "/api/v1/budget/allocations/{$id}/transitions/confirm", 5)->assertOk();

        $amounts = FundLedgerEntry::query()->where('fund_allocation_id', $id)->orderBy('entry_number')->pluck('amount')->map(static fn ($value): string => (string) $value)->all();
        $this->assertSame(['500000.00', '200000.00'], $amounts);
    }

    #[Test]
    public function the_final_ppmp_starts_from_the_locked_indicative_app_and_stays_within_the_allocation(): void
    {
        $this->prepareLockedApp();
        $fund = $this->recordedFund('MOOE', '5000000.00');

        $this->as($this->divisionHead)->postJson('/api/v1/budget/final-ppmps', ['fiscal_year' => 2027, 'office_code' => 'MED-SVC'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'FINAL_PPMP_NO_ALLOCATION');

        $this->confirmedAllocation([['fund_id' => $fund, 'amount' => '1100000.00']]);

        $ppmp = $this->as($this->divisionHead)->postJson('/api/v1/budget/final-ppmps', ['fiscal_year' => 2027, 'office_code' => 'MED-SVC'])->assertCreated();
        $id = $ppmp->json('data.id');

        $workspace = $this->as($this->divisionHead)->getJson('/api/v1/budget/workspace')->assertOk();
        $items = $workspace->json('data.collections.finalPpmps.0.items');
        $this->assertCount(2, $items);
        $this->assertSame($fund, $items[0]['fundId']);
        $this->assertSame('1200000.00', number_format(array_sum(array_map(static fn (array $item): float => (float) $item['amount'], $items)), 2, '.', ''));

        // 1,200,000 planned against 1,100,000 allocated.
        $this->move($this->divisionHead, "/api/v1/budget/final-ppmps/{$id}/transitions/submit", 1)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'GATE_BLOCKED');

        $this->as($this->divisionHead)->deleteJson("/api/v1/budget/final-ppmps/{$id}/items/".$items[1]['id'], ['reason' => 'Moved to FY 2028.'], ['If-Match' => '"1"'])->assertOk();

        $this->move($this->divisionHead, "/api/v1/budget/final-ppmps/{$id}/transitions/submit", 1)->assertOk();
        $this->move($this->divisionHead, "/api/v1/budget/final-ppmps/{$id}/transitions/approve", 2)->assertForbidden();
        $this->move($this->budgetOfficer, "/api/v1/budget/final-ppmps/{$id}/transitions/approve", 2)->assertOk();
    }

    #[Test]
    public function the_final_app_is_consolidated_approved_locked_and_changed_only_by_a_new_version(): void
    {
        $this->prepareLockedApp();
        $fund = $this->recordedFund('MOOE', '5000000.00');
        $this->confirmedAllocation([['fund_id' => $fund, 'amount' => '2000000.00']]);

        $ppmp = $this->as($this->divisionHead)->postJson('/api/v1/budget/final-ppmps', ['fiscal_year' => 2027, 'office_code' => 'MED-SVC'])->assertCreated()->json('data.id');
        $this->move($this->divisionHead, "/api/v1/budget/final-ppmps/{$ppmp}/transitions/submit", 1)->assertOk();
        $this->move($this->budgetOfficer, "/api/v1/budget/final-ppmps/{$ppmp}/transitions/approve", 2)->assertOk();

        $app = $this->as($this->bacSecretariat)->postJson('/api/v1/budget/final-apps', ['fiscal_year' => 2027])->assertCreated();
        $appId = $app->json('data.id');

        $this->move($this->bacSecretariat, "/api/v1/budget/final-apps/{$appId}/transitions/submit", 1)->assertOk();
        $this->move($this->hope, "/api/v1/budget/final-apps/{$appId}/transitions/approve", 2)->assertOk();
        $this->move($this->bacSecretariat, "/api/v1/budget/final-apps/{$appId}/transitions/lock", 3)->assertOk();

        $this->as($this->bacSecretariat)->postJson('/api/v1/budget/final-apps', ['fiscal_year' => 2027])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'FINAL_APP_UNCHANGED');

        $this->expectException(QueryException::class);
        DB::table('final_apps')->where('id', $appId)->update(['revision_note' => 'edited']);
    }

    #[Test]
    public function a_revised_final_ppmp_needs_a_new_final_app_version(): void
    {
        $this->prepareLockedApp();
        $fund = $this->recordedFund('MOOE', '5000000.00');
        $this->confirmedAllocation([['fund_id' => $fund, 'amount' => '2000000.00']]);

        $v1 = $this->as($this->divisionHead)->postJson('/api/v1/budget/final-ppmps', ['fiscal_year' => 2027, 'office_code' => 'MED-SVC'])->assertCreated()->json('data.id');
        $this->move($this->divisionHead, "/api/v1/budget/final-ppmps/{$v1}/transitions/submit", 1)->assertOk();
        $this->move($this->budgetOfficer, "/api/v1/budget/final-ppmps/{$v1}/transitions/approve", 2)->assertOk();

        $app = $this->as($this->bacSecretariat)->postJson('/api/v1/budget/final-apps', ['fiscal_year' => 2027])->assertCreated()->json('data.id');
        $this->move($this->bacSecretariat, "/api/v1/budget/final-apps/{$app}/transitions/submit", 1)->assertOk();

        $v2 = $this->as($this->divisionHead)->postJson("/api/v1/budget/final-ppmps/{$v1}/revise", ['note' => 'Quantities corrected.'])->assertCreated()->json('data.id');
        $this->move($this->divisionHead, "/api/v1/budget/final-ppmps/{$v2}/transitions/submit", 1)->assertOk();
        $this->move($this->budgetOfficer, "/api/v1/budget/final-ppmps/{$v2}/transitions/approve", 2)->assertOk();

        // The APP in progress was built from v1, which is no longer current.
        $this->move($this->hope, "/api/v1/budget/final-apps/{$app}/transitions/approve", 2)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'GATE_BLOCKED');

        $this->as($this->budgetOfficer)->getJson('/api/v1/budget/workspace')
            ->assertOk()
            ->assertJsonPath('data.collections.finalPpmps.0.supersededById', $v2)
            ->assertJsonPath('data.collections.finalPpmps.1.supersedesId', $v1);
    }

    #[Test]
    public function the_workspace_follows_office_scope(): void
    {
        $fund = $this->recordedFund();
        $this->confirmedAllocation([['fund_id' => $fund, 'amount' => '1000000.00']]);

        $this->as($this->budgetOfficer)->getJson('/api/v1/budget/workspace')
            ->assertOk()
            ->assertJsonPath('data.collections.funds.0.status', 'allocated')
            ->assertJsonPath('data.collections.allocations.0.officeId', 'MED-SVC')
            ->assertJsonPath('data.collections.allocations.0.status', 'confirmed')
            ->assertJsonPath('data.collections.allocations.0.confirmedAmount', '1000000.00');

        $this->as($this->proponent)->getJson('/api/v1/budget/workspace')
            ->assertOk()
            ->assertJsonCount(1, 'data.collections.allocations');
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature\Contract;

use App\Models\ContractCloseout;
use Tests\Support\Procurement\ProcurementTestCase;

/** IRR Sec. 90.1 warranty at close-out, and the COA GAM Appendix 60 Purchase Request number. */
final class WarrantyAndNumberingTest extends ProcurementTestCase
{
    public function test_close_out_records_the_irr_warranty_and_prs_are_numbered_per_coa(): void
    {
        $flow = $this->ntpIssuedContract('450000.00');
        $this->artisan('bpms:load-irr-rules', ['--actor' => $this->planningOfficer->email, '--effective-from' => '2026-02-01'])->assertSuccessful();
        $inspector = $this->staff('inspector@bpms.local', 'Inspection Officer', 'inspection_officer');
        $base = "/api/v1/contracts/{$flow['contract']}";

        $milestone = $this->as($this->procurementOfficer)->postJson("{$base}/milestones", ['title' => 'Delivery', 'deliverable' => 'Goods', 'due_on' => now()->addDays(30)->format('Y-m-d'), 'responsible' => 'Supplier'])->assertCreated()->json('data.id');
        $delivery = $this->as($inspector)->postJson("{$base}/deliveries", ['milestone_id' => $milestone, 'reference' => 'DR-1', 'delivered_on' => now()->format('Y-m-d'), 'description' => 'Delivered.'])->assertCreated()->json('data.id');
        $this->as($inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/inspection", ['result' => 'passed', 'findings' => 'Conforms.', 'inspected_on' => now()->format('Y-m-d')])->assertCreated();
        $this->as($inspector)->postJson("/api/v1/contracts/deliveries/{$delivery}/acceptance", ['decision' => 'accepted'])->assertCreated();

        $closeout = fn (array $extra) => $this->as($this->procurementOfficer)->postJson("{$base}/closeout", ['evidence_reference' => 'Certificate of final acceptance', 'remarks' => 'Done.', ...$extra]);
        $closeout([])->assertUnprocessable()->assertJsonPath('error.code', 'WARRANTY_KIND_REQUIRED');
        $closeout(['warranty_kind' => 'non_expendable', 'retention_percent' => '6'])->assertUnprocessable()->assertJsonPath('error.code', 'RETENTION_OUT_OF_RANGE');
        // The close-out checklist (IRR Sec. 68.6 and 90.1 starting values): every item confirmed.
        $closeout(['warranty_kind' => 'non_expendable', 'checklist' => ['final_acceptance']])->assertUnprocessable()->assertJsonPath('error.code', 'CLOSEOUT_CHECKLIST_INCOMPLETE');
        $closeout(['warranty_kind' => 'non_expendable', 'checklist' => ['final_acceptance', 'warranty_security', 'performance_security']])->assertCreated();

        $row = ContractCloseout::query()->where('contract_id', $flow['contract'])->sole();
        $this->assertSame('1.00', (string) $row->retention_percent);
        $this->assertSame(now('Asia/Manila')->addYear()->format('Y'), substr((string) $row->warranty_until, 0, 4));

        // A new PR after the migration: 0000-00-0000, serial - month - year.
        \Illuminate\Support\Facades\DB::table('numbering_schemes')->where('code', 'procurement.pr')->update(['format_template' => '{sequence:4}-{month}-{fiscal_year}']);
        $number = app(\App\Application\Policy\NumberGenerator::class)->next('procurement.pr', ['fiscal_year' => '2027']);
        $this->assertMatchesRegularExpression('/^\d{4}-'.now('Asia/Manila')->format('m').'-2027$/', $number);
    }
}

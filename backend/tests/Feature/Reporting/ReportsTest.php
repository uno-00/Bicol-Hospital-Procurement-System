<?php

declare(strict_types=1);

namespace Tests\Feature\Reporting;

use App\Domain\Identity\OfficeScopeType;
use App\Models\Office;
use App\Models\ReportRun;
use App\Models\User;
use App\Models\UserOfficeScope;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Procurement\ProcurementTestCase;

final class ReportsTest extends ProcurementTestCase
{
    private User $auditor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->auditor = $this->staff('auditor@bpms.local', 'COA Auditor', 'auditor');
    }

    /** An end user of an office that has no procurement records. */
    private function otherOfficeUser(): User
    {
        if (($existing = User::query()->where('email', 'otheroffice@bpms.local')->first()) !== null) {
            return $existing;
        }

        $other = Office::query()->where('code', 'PLANNING')->firstOrFail();
        $user = $this->staff('otheroffice@bpms.local', 'Other Office', 'end_user', false);
        $user->office_id = $other->id;
        $user->save();
        UserOfficeScope::query()->where('user_id', $user->id)->update(['office_id' => $other->id, 'scope_type' => OfficeScopeType::OwnOffice->value]);

        return $user->fresh();
    }

    #[Test]
    public function the_catalog_and_exports_follow_permissions(): void
    {
        $proponentCatalog = $this->as($this->proponent)->getJson('/api/v1/reports')->assertOk()->json('data.reports');
        $this->assertSame(['procurement_pipeline', 'procurement_monitoring', 'ppmp_app_variance'], array_column($proponentCatalog, 'code'));
        $this->assertSame([], $proponentCatalog[0]['exports']);

        $auditorCatalog = $this->as($this->auditor)->getJson('/api/v1/reports')->assertOk()->json('data.reports');
        $this->assertCount(7, $auditorCatalog);
        $this->assertSame(['csv', 'xlsx', 'pdf'], $auditorCatalog[0]['exports']);

        $this->as($this->proponent)->getJson('/api/v1/reports/budget_utilization')->assertForbidden();
        $this->as($this->proponent)->getJson('/api/v1/reports/procurement_pipeline?format=csv')->assertForbidden();
        $this->as($this->proponent)->getJson('/api/v1/reports/no_such_report')->assertUnprocessable()->assertJsonPath('error.code', 'REPORT_UNKNOWN');
        $this->as($this->hope)->getJson('/api/v1/reports/audit_trail')->assertForbidden();
        $this->as($this->hope)->getJson('/api/v1/reports/runs')->assertForbidden();
    }

    #[Test]
    public function every_report_runs_within_scope_exports_and_is_recorded(): void
    {
        $refs = $this->ntpIssuedContract();
        $this->as($this->bacSecretariat)->postJson("/api/v1/procurement/activities/{$refs['activity']}/suspend", ['reason' => 'Test red flag.'])->assertOk();

        $pipeline = $this->as($this->hope)->getJson('/api/v1/reports/procurement_pipeline?fiscal_year=2027')->assertOk()->json('data');
        $this->assertCount(1, $pipeline['rows']);
        $this->assertSame('ntp_issued', $pipeline['rows'][0]['stage']);
        $this->assertCount(1, $this->as($this->proponent)->getJson('/api/v1/reports/procurement_pipeline')->json('data.rows'));
        $this->assertCount(0, $this->as($this->otherOfficeUser())->getJson('/api/v1/reports/procurement_pipeline')->json('data.rows'));

        $variance = $this->as($this->hope)->getJson('/api/v1/reports/ppmp_app_variance?fiscal_year=2027')->assertOk()->json('data.rows');
        $this->assertNotEmpty($variance);

        $utilization = $this->as($this->hope)->getJson('/api/v1/reports/budget_utilization?fiscal_year=2027')->assertOk()->json('data.rows');
        $this->assertSame('0.00', $utilization[0]['reserved']);
        $this->assertNotSame('0.00', $utilization[0]['committed']);

        $this->as($this->auditor)->getJson('/api/v1/reports/supplier_compliance?within_days=1000')->assertUnprocessable();
        $compliance = $this->as($this->auditor)->getJson('/api/v1/reports/supplier_compliance?within_days=365')->assertOk()->json('data.rows');
        $this->assertSame('Sole Bidder Corp.', $compliance[0]['supplier']);
        $this->assertSame('approved', $compliance[0]['status']);
        $this->assertSame([], $compliance[0]['problems']);

        $audit = $this->as($this->auditor)->getJson('/api/v1/reports/audit_trail?entity_type=procurement_activity&entity_id='.$refs['activity'])->assertOk()->json('data.rows');
        $this->assertGreaterThan(10, count($audit));
        $this->assertNotNull($audit[0]['hash']);

        $flags = $this->as($this->auditor)->getJson('/api/v1/reports/red_flags')->assertOk()->json('data.rows');
        $this->assertContains('Suspended activity', array_column($flags, 'flag'));

        $csv = $this->as($this->hope)->get('/api/v1/reports/procurement_pipeline?format=csv');
        $csv->assertOk();
        $this->assertStringContainsString('text/csv', $csv->headers->get('Content-Type'));
        $this->assertStringContainsString('Reference,Title', $csv->getContent());

        $xlsx = $this->as($this->hope)->get('/api/v1/reports/procurement_pipeline?format=xlsx');
        $xlsx->assertOk();
        $path = tempnam(sys_get_temp_dir(), 'xlsx-test');
        file_put_contents($path, $xlsx->getContent());
        $zip = new \ZipArchive;
        $this->assertTrue($zip->open($path) === true);
        $this->assertStringContainsString('Reference', (string) $zip->getFromName('xl/worksheets/sheet1.xml'));
        $zip->close();
        @unlink($path);

        $pdf = $this->as($this->hope)->get('/api/v1/reports/procurement_pipeline?format=pdf');
        $pdf->assertOk();
        $this->assertStringStartsWith('%PDF', $pdf->getContent());

        $this->assertSame(11, ReportRun::query()->count());
        $history = $this->as($this->auditor)->getJson('/api/v1/reports/runs')->assertOk()->json('data.runs');
        $this->assertCount(11, $history);
        $this->assertTrue(\App\Models\AuditEvent::query()->where('action', 'report.run')->count() === 11);

        $this->expectException(QueryException::class);
        DB::table('report_runs')->delete();
    }

    #[Test]
    public function the_audit_trail_shows_when_the_event_happened_and_every_role_reads_its_own_notifications(): void
    {
        $this->as($this->auditor)->getJson('/api/v1/reports/procurement_pipeline')->assertOk();
        $event = \App\Models\AuditEvent::query()->where('action', 'report.run')->latest('sequence')->firstOrFail();
        $rows = $this->as($this->auditor)->getJson('/api/v1/reports/audit_trail?action=report.run')->assertOk()->json('data.rows');
        $this->assertSame($event->occurred_at->toIso8601String(), end($rows)['at']);

        foreach (\App\Domain\Planning\PlanningRoleBundles::all() as $code => $bundle) {
            $this->assertContains('notification.own.view', $bundle['permissions'], $code);
        }

        $this->as($this->auditor)->getJson('/api/v1/notifications')->assertOk();
    }

    #[Test]
    public function a_csv_cell_cannot_inject_a_spreadsheet_formula(): void
    {
        $csv = app(\App\Infrastructure\Reporting\ReportExporter::class)->csv([['key' => 'a', 'label' => 'A']], [['a' => '=HYPERLINK("http://evil")'], ['a' => '-5']]);
        $this->assertStringContainsString("'=HYPERLINK", $csv);
        $this->assertStringContainsString("\n-5", $csv);
    }

    #[Test]
    public function dashboards_show_the_queue_and_management_figures_by_permission(): void
    {
        $this->ntpIssuedContract();
        $this->as($this->bacSecretariat)->getJson('/api/v1/dashboard')->assertOk()->assertJsonStructure(['data' => ['my_queue', 'my_queue_total']]);
        $this->as($this->bacSecretariat)->getJson('/api/v1/dashboard/management')->assertForbidden();
        $management = $this->as($this->hope)->getJson('/api/v1/dashboard/management')->assertOk()->json('data');
        $this->assertSame(1, $management['activities_by_stage']['ntp_issued']['count']);
        $this->assertSame(1, $management['awards_this_year']);
    }
}

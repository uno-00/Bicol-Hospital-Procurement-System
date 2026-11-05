<?php

declare(strict_types=1);

namespace Tests\Feature\Reporting;

use Tests\Support\Procurement\ProcurementTestCase;

/** The GPPB Procurement Monitoring Report, built from the recorded events (IRR Sec. 42.1(k)). */
final class ProcurementMonitoringReportTest extends ProcurementTestCase
{
    public function test_the_pmr_lists_each_procurement_with_its_actual_dates(): void
    {
        $flow = $this->ntpIssuedContract('450000.00');
        $this->grantPermission($this->hope, 'report.operational.run');
        $this->grantPermission($this->hope, 'report.catalog.view');

        $rows = $this->as($this->hope)->getJson('/api/v1/reports/procurement_monitoring?fiscal_year=2027')->assertOk()->json('data.rows');
        $row = collect($rows)->firstWhere('reference', \App\Models\ProcurementActivity::query()->findOrFail($flow['activity'])->business_number);

        $this->assertNotNull($row);
        $this->assertNotNull($row['opening']);
        $this->assertNotNull($row['noa']);
        $this->assertNotNull($row['ntp']);
        $this->assertSame('450000.00', $row['contract_cost']);
        $this->assertSame('No', $row['early_procurement']);
    }
}

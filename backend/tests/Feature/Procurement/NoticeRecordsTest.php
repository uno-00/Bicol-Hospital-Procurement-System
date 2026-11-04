<?php

declare(strict_types=1);

namespace Tests\Feature\Procurement;

use App\Models\AuditEvent;
use App\Models\Award;
use App\Models\Contract;
use Tests\Support\Procurement\ProcurementTestCase;

/** Staff record the supplier's receipt of the NOA and NTP and the PhilGEPS references, once, from evidence. */
final class NoticeRecordsTest extends ProcurementTestCase
{
    public function test_receipts_and_postings_are_recorded_once_by_permitted_staff(): void
    {
        $flow = $this->ntpIssuedContract();
        $today = now()->format('Y-m-d');
        $award = "/api/v1/bidding/awards/{$flow['award']}";
        $contract = "/api/v1/contracts/{$flow['contract']}";

        $this->as($this->bacSecretariat)->postJson("{$award}/noa-receipt", ['received_by' => 'Rep', 'received_on' => $today])
            ->assertUnprocessable()->assertJsonPath('error.code', 'RECEIVED_BY_REQUIRED');
        $this->as($this->bacSecretariat)->postJson("{$award}/noa-receipt", ['received_by' => 'Juan Dela Cruz, Owner', 'received_on' => now()->addDays(3)->format('Y-m-d')])
            ->assertUnprocessable()->assertJsonPath('error.code', 'RECEIVED_ON_INVALID');
        $this->as($this->bacSecretariat)->postJson("{$award}/noa-receipt", ['received_by' => 'Juan Dela Cruz, Owner', 'received_on' => $today])->assertOk();
        $this->as($this->bacSecretariat)->postJson("{$award}/noa-receipt", ['received_by' => 'Someone Else, Owner', 'received_on' => $today])
            ->assertUnprocessable()->assertJsonPath('error.code', 'RECEIPT_ALREADY_RECORDED');
        $this->as($this->bacSecretariat)->postJson("{$award}/philgeps-notice", ['reference' => 'PG-AWD-2027-0001'])->assertOk();

        $this->as($this->twg)->postJson("{$contract}/ntp-receipt", ['received_by' => 'Juan Dela Cruz, Owner', 'received_on' => $today])->assertForbidden();
        $this->as($this->procurementOfficer)->postJson("{$contract}/ntp-receipt", ['received_by' => 'Juan Dela Cruz, Owner', 'received_on' => $today])->assertOk();
        $this->as($this->procurementOfficer)->postJson("{$contract}/philgeps-notice", ['reference' => 'PG-CTR-2027-0001'])->assertOk();

        $this->assertSame('Juan Dela Cruz, Owner', Award::query()->findOrFail($flow['award'])->noa_received_by);
        // The contract time runs from the receipt of the NTP.
        $this->assertSame($today, Contract::query()->findOrFail($flow['contract'])->ntp_effective_on?->format('Y-m-d'));
        $this->assertSame('PG-CTR-2027-0001', Contract::query()->findOrFail($flow['contract'])->philgeps_notice_reference);
        foreach (['noa.receipt.recorded', 'award.philgeps_notice.recorded', 'ntp.receipt.recorded', 'contract.philgeps_notice.recorded'] as $action) {
            $this->assertTrue(AuditEvent::query()->where('action', $action)->exists(), $action);
        }

        $award = collect($this->as($this->bacSecretariat)->getJson('/api/v1/procurement/workspace')->assertOk()->json('data.collections.awards'))->firstWhere('id', $flow['award']);
        $this->assertSame($today, $award['noaReceivedAt']);
        $this->assertSame('PG-AWD-2027-0001', $award['philgepsNotice']['reference']);
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature\Procurement;

use App\Models\SignatoryDesignation;
use Tests\Support\Procurement\ProcurementTestCase;

/** IRR of RA No. 12009, Sec. 41.2.5: who may not sit on the BAC. */
final class BacCompositionRuleTest extends ProcurementTestCase
{
    private function committee(): string
    {
        return $this->as($this->bacSecretariat)->postJson('/api/v1/bac/committees', ['kind' => 'bac', 'name' => 'BRHMC Bids and Awards Committee', 'basis' => 'Office Order (test)', 'effective_from' => '2026-01-01'])->assertCreated()->json('data.id');
    }

    private function designate(string $position, int $userId): void
    {
        SignatoryDesignation::query()->create(['position' => $position, 'user_id' => $userId, 'effective_from' => '2026-01-01', 'basis' => 'Office Order (test)', 'designated_by' => $this->bacSecretariat->id]);
    }

    public function test_the_hope_cannot_be_added_to_the_bac(): void
    {
        $committee = $this->committee();
        $this->designate('hope', $this->hope->id);

        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/committees/{$committee}/members", ['user_email' => $this->hope->email, 'member_role' => 'member', 'effective_from' => '2026-02-01'])
            ->assertStatus(422)->assertJsonPath('error.code', 'BAC_MEMBER_IS_HOPE');
    }

    public function test_the_chief_accountant_cannot_be_a_regular_member_but_may_hold_a_non_voting_role(): void
    {
        $committee = $this->committee();
        $accountant = $this->staff('chief.accountant@bpms.local', 'Chief Accountant', 'bac_member');
        $this->designate('chief_accountant', $accountant->id);

        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/committees/{$committee}/members", ['user_email' => $accountant->email, 'member_role' => 'member', 'effective_from' => '2026-02-01'])
            ->assertStatus(422)->assertJsonPath('error.code', 'BAC_MEMBER_IS_CHIEF_ACCOUNTANT');

        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/committees/{$committee}/members", ['user_email' => $accountant->email, 'member_role' => 'provisional_member', 'effective_from' => '2026-02-01'])
            ->assertCreated();
    }

    public function test_a_new_membership_keeps_its_office_order(): void
    {
        $committee = $this->committee();

        $id = $this->as($this->bacSecretariat)->postJson("/api/v1/bac/committees/{$committee}/members", ['user_email' => $this->bacMember->email, 'member_role' => 'member', 'effective_from' => '2026-02-01', 'basis' => '2026-034 — Added to complete the BAC'])
            ->assertCreated()->json('data.id');

        $this->assertSame('2026-034 — Added to complete the BAC', \App\Models\BacCommitteeMember::query()->findOrFail($id)->basis);
        $this->assertDatabaseHas('audit_events', ['action' => 'bac.member.added', 'entity_id' => $committee, 'reason' => '2026-034 — Added to complete the BAC']);
    }

    public function test_an_ended_designation_no_longer_bars_the_person(): void
    {
        $committee = $this->committee();
        SignatoryDesignation::query()->create(['position' => 'hope', 'user_id' => $this->bacMember->id, 'effective_from' => '2025-01-01', 'effective_to' => '2025-12-31', 'basis' => 'Office Order (test)', 'designated_by' => $this->bacSecretariat->id]);

        $this->as($this->bacSecretariat)->postJson("/api/v1/bac/committees/{$committee}/members", ['user_email' => $this->bacMember->email, 'member_role' => 'member', 'effective_from' => '2026-02-01'])
            ->assertCreated();
    }
}

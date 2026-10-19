<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use App\Models\AuditEvent;
use App\Models\Office;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class PpmpDivisionAndRevisionTest extends PlanningTestCase
{
    private function asDivisionHead(): void
    {
        $this->actingAs($this->divisionHead, 'internal');
    }

    private function createPpmpAs(string $budgetCallId, string $scope, ?int $officeId = null): TestResponse
    {
        return $this->postJson('/api/v1/planning/indicative-ppmp', array_filter([
            'budget_call_id' => $budgetCallId,
            'office_id' => $officeId,
            'scope' => $scope,
        ], static fn ($value): bool => $value !== null));
    }

    private function otherDivision(): Office
    {
        return Office::query()->create([
            'parent_id' => Office::query()->where('code', 'BRHMC')->value('id'),
            'code' => 'NURSING',
            'name' => 'Nursing Division',
            'type' => 'division',
            'status' => 'active',
        ]);
    }

    private function revise(string $ppmpId, ?string $reason = 'Proposal amounts updated.'): TestResponse
    {
        $this->actingAs($this->planningOfficer, 'internal');

        return $this->postJson('/api/v1/planning/indicative-ppmp/'.$ppmpId.'/revise', $reason === null ? [] : ['reason' => $reason]);
    }

    #[Test]
    public function division_head_prepares_and_consolidates_own_division_ppmp(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $this->approveProposal($context['proposal_id'], $context['create']->json('data.workflow.record_version'));

        $this->asDivisionHead();
        $ppmp = $this->createPpmpAs($context['call_id'], 'division', (int) $this->divisionHead->office_id)
            ->assertCreated();

        $this->postJson(
            '/api/v1/planning/indicative-ppmp/'.$ppmp->json('data.id').'/consolidate',
            [],
            ['If-Match' => '"'.$ppmp->json('data.record_version').'"'],
        )
            ->assertOk()
            ->assertJsonPath('data.status', 'consolidated')
            ->assertJsonCount(1, 'data.items');
    }

    #[Test]
    public function division_head_cannot_prepare_another_division_or_the_agency_ppmp(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $other = $this->otherDivision();

        $this->asDivisionHead();

        $this->createPpmpAs($context['call_id'], 'division', $other->id)
            ->assertForbidden()
            ->assertJsonPath('error.code', 'SCOPE_DENIED');

        $this->createPpmpAs($context['call_id'], 'agency')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'SCOPE_DENIED');
    }

    #[Test]
    public function division_head_sees_only_own_division_ppmps(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $other = $this->otherDivision();

        $own = $this->createDivisionPpmp($context['call_id'], (int) $this->proponent->office_id)->assertCreated();
        $foreign = $this->createDivisionPpmp($context['call_id'], $other->id)->assertCreated();

        $this->asDivisionHead();

        $this->getJson('/api/v1/planning/budget-calls/'.$context['call_id'].'/indicative-ppmp')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $own->json('data.id'));

        $this->getJson('/api/v1/planning/indicative-ppmp/'.$foreign->json('data.id'))
            ->assertForbidden()
            ->assertJsonPath('error.code', 'SCOPE_DENIED');
    }

    #[Test]
    public function revision_creates_a_new_version_and_leaves_the_old_one_unchanged(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $this->approveProposal($context['proposal_id'], $context['create']->json('data.workflow.record_version'));
        $ppmp = $this->createDivisionPpmp($context['call_id'], (int) $this->proponent->office_id)->assertCreated();
        $v1 = $ppmp->json('data.id');
        $this->consolidatePpmp($v1, $ppmp->json('data.record_version'))->assertOk();

        $this->actingAs($this->planningOfficer, 'internal');

        $this->revise($v1, null)->assertUnprocessable();

        $v2 = $this->revise($v1)
            ->assertCreated()
            ->assertJsonPath('data.version_number', 2)
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.supersedes_ppmp_version_id', $v1)
            ->assertJsonPath('data.revision_reason', 'Proposal amounts updated.');

        $this->consolidatePpmp($v2->json('data.id'), $v2->json('data.record_version'))
            ->assertOk()
            ->assertJsonCount(1, 'data.items');

        $this->getJson('/api/v1/planning/indicative-ppmp/'.$v1)
            ->assertOk()
            ->assertJsonPath('data.status', 'consolidated')
            ->assertJsonPath('data.superseded_by_ppmp_version_id', $v2->json('data.id'));

        $this->consolidatePpmp($v1, 2)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'PPMP_SUPERSEDED');

        $this->revise($v1)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'PPMP_SUPERSEDED');

        $this->assertTrue(AuditEvent::query()->where('action', 'planning.ppmp.revision_created')->exists());
    }

    #[Test]
    public function draft_ppmp_cannot_be_revised(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $ppmp = $this->createDivisionPpmp($context['call_id'], (int) $this->proponent->office_id)->assertCreated();

        $this->actingAs($this->planningOfficer, 'internal');

        $this->revise($ppmp->json('data.id'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'PPMP_NOT_REVISABLE');
    }

    #[Test]
    public function revised_agency_ppmp_gives_a_new_bp202_version_until_ranking_starts(): void
    {
        $context = $this->prepareAgencyConsolidatedPpmp();
        $first = $this->generateBp202Wfp($context['call_id'])->assertCreated()->assertJsonPath('data.version_number', 1);

        $this->generateBp202Wfp($context['call_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'BP202_WFP_PACKAGE_EXISTS');

        $v2 = $this->revise($context['agency_ppmp_id'])->assertCreated();

        $this->generateBp202Wfp($context['call_id'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'AGENCY_PPMP_NOT_READY');

        $this->consolidatePpmp($v2->json('data.id'), $v2->json('data.record_version'))->assertOk();

        $this->generateBp202Wfp($context['call_id'])
            ->assertCreated()
            ->assertJsonPath('data.version_number', 2)
            ->assertJsonPath('data.supersedes_package_id', $first->json('data.id'))
            ->assertJsonPath('data.source_ppmp_version_id', $v2->json('data.id'));

        $this->activateRankingMethod();
        $this->createRanking($context['call_id'])->assertCreated();

        $this->revise($v2->json('data.id'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'PPMP_LOCKED_BY_RANKING');
    }
}

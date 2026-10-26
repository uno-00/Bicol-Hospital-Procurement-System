<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use App\Models\ProjectProposalSnapshot;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

final class PlanningSectionTest extends PlanningTestCase
{
    #[Test]
    public function submit_is_blocked_when_planning_sections_are_incomplete(): void
    {
        $call = $this->createBudgetCall($this->budgetOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->budgetOfficer, $callId, $call->json('data.record_version'))->assertOk();

        $create = $this->createProposal($this->proponent, $callId, [
            'sections' => [
                'hgdg' => ['summary' => 'Only HGDG filled in'],
            ],
        ]);

        $proposalId = $create->json('data.id');

        $this->transitionProposal($this->proponent, $proposalId, 'submit', $create->json('data.workflow.record_version'))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'GATE_BLOCKED');

        $this->actingAs($this->proponent, 'internal');

        $this->getJson('/api/v1/planning/proposals/'.$proposalId.'/completeness')
            ->assertOk()
            ->assertJsonPath('data.is_complete', false)
            ->assertJsonStructure(['data' => ['missing_items']]);
    }

    #[Test]
    public function blank_section_text_is_kept_blank_not_null(): void
    {
        $call = $this->createBudgetCall($this->budgetOfficer);
        $callId = $call->json('data.id');
        $this->openBudgetCall($this->budgetOfficer, $callId, $call->json('data.record_version'))->assertOk();

        $create = $this->createProposal($this->proponent, $callId, [
            'objective' => '',
            'sections' => [
                'hgdg' => ['eligible' => null, 'genderIssue' => '', 'remarks' => ['A1' => '']],
                'tor' => ['title' => '', 'parts' => [['id' => 'tp-1', 'heading' => '', 'content' => '<p>Scope</p>']]],
            ],
        ])->assertCreated();

        $sections = collect($create->json('data.planning_sections'))->keyBy('section_type');

        $this->assertNull($create->json('data.objective'));
        $this->assertNull($sections['hgdg']['content']['eligible']);
        $this->assertSame('', $sections['hgdg']['content']['genderIssue']);
        $this->assertSame('', $sections['hgdg']['content']['remarks']['A1']);
        $this->assertSame('', $sections['tor']['content']['title']);
        $this->assertSame('', $sections['tor']['content']['parts'][0]['heading']);

        $this->patchJson('/api/v1/planning/proposals/'.$create->json('data.id'), [
            'sections' => ['hgdg' => ['eligible' => false, 'genderIssue' => '']],
        ], ['If-Match' => '"'.$create->json('data.record_version').'"'])
            ->assertOk()
            ->assertJsonPath('data.planning_sections.0.content.genderIssue', '');
    }

    #[Test]
    public function proponent_can_update_section_with_section_permission(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $proposalId = $context['proposal_id'];
        $sectionVersion = $context['create']->json('data.planning_sections.0.record_version');
        $sectionType = $context['create']->json('data.planning_sections.0.section_type');

        $this->updateSection(
            $this->proponent,
            $proposalId,
            $sectionType,
            ['summary' => 'Updated HGDG content'],
            $sectionVersion,
        )->assertOk()
            ->assertJsonPath('data.content.summary', 'Updated HGDG content');
    }

    #[Test]
    public function submit_and_return_create_preservation_snapshots(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);
        $proposalId = $context['proposal_id'];
        $workflowVersion = $context['create']->json('data.workflow.record_version');

        $this->transitionProposal($this->proponent, $proposalId, 'submit', $workflowVersion)
            ->assertOk();

        $this->transitionProposal($this->divisionHead, $proposalId, 'return', 2, 'Please revise TOR scope.')
            ->assertOk()
            ->assertJsonPath('data.workflow.current_state', 'returned');

        $this->assertSame(2, ProjectProposalSnapshot::query()->where('project_proposal_id', $proposalId)->count());

        $this->actingAs($this->proponent, 'internal');

        $this->actingAs($this->proponent, 'internal');

        $snapshots = $this->getJson('/api/v1/planning/proposals/'.$proposalId.'/snapshots')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->json('data');

        $reasons = array_column($snapshots, 'reason');

        $this->assertContains('submitted', $reasons);
        $this->assertContains('returned', $reasons);
    }

    #[Test]
    public function completeness_endpoint_reports_ready_proposal(): void
    {
        $context = $this->createOpenBudgetCallWithCompleteProposal($this->proponent);

        $this->actingAs($this->proponent, 'internal');

        $this->getJson('/api/v1/planning/proposals/'.$context['proposal_id'].'/completeness')
            ->assertOk()
            ->assertJsonPath('data.is_complete', true)
            ->assertJsonPath('data.missing_items', []);
    }
}

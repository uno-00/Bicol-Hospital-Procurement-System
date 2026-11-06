<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Procurement;

use App\Application\BAC\BacService;
use App\Application\MYCA\MycaService;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Http\Controllers\Api\V1\Concerns\RunsTransitions;
use App\Http\Controllers\Controller;
use App\Models\BacCommittee;
use App\Models\BacCommitteeMember;
use App\Models\ProjectProposal;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Phase 2.5: BAC and TWG committees, members, and MYCA requests. */
final class BacMycaController extends Controller
{
    use RunsTransitions;

    public function createCommittee(Request $request, BacService $bac): JsonResponse
    {
        $validated = $request->validate([
            'kind' => ['required', 'in:bac,twg'],
            'name' => ['required', 'string', 'max:255'],
            'basis' => ['nullable', 'string', 'max:500'],
            'effective_from' => ['required', 'date_format:Y-m-d'],
            'effective_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:effective_from'],
        ]);

        $committee = $bac->createCommittee($validated['kind'], $validated['name'], $validated['basis'] ?? '', $validated['effective_from'], $validated['effective_to'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $committee->id], status: 201);
    }

    public function addMember(string $committee, Request $request, BacService $bac): JsonResponse
    {
        $validated = $request->validate([
            'user_email' => ['required', 'email', 'exists:users,email'],
            'member_role' => ['required', 'string', 'in:'.implode(',', BacService::MEMBER_ROLES)],
            'effective_from' => ['required', 'date_format:Y-m-d'],
            'basis' => ['nullable', 'string', 'max:500'],
        ]);

        $member = $bac->addMember(BacCommittee::query()->findOrFail($committee), (int) User::query()->where('email', $validated['user_email'])->value('id'), $validated['member_role'], $validated['effective_from'], $this->user($request), $this->requestId($request), $validated['basis'] ?? null);

        return ApiResponse::data(['id' => $member->id], status: 201);
    }

    public function endMember(string $membership, Request $request, BacService $bac): JsonResponse
    {
        $validated = $request->validate(['effective_to' => ['required', 'date_format:Y-m-d'], 'reason' => ['required', 'string', 'max:2000']]);
        $row = $bac->endMember(BacCommitteeMember::query()->findOrFail($membership), $validated['effective_to'], $validated['reason'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'effective_to' => $validated['effective_to']]);
    }

    public function createMyca(Request $request, MycaService $mycas): JsonResponse
    {
        $validated = $request->validate([
            'project_proposal_id' => ['required', 'string', 'size:26'],
            'title' => ['required', 'string', 'max:255'],
            'year_amounts' => ['required', 'array', 'min:2'],
            'year_amounts.*' => ['numeric', 'min:0'],
            'justification' => ['required', 'string', 'max:20000'],
        ]);

        $record = $mycas->create(ProjectProposal::query()->findOrFail($validated['project_proposal_id']), $validated['title'], $validated['year_amounts'], $validated['justification'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'business_number' => $record->business_number, 'workflow_record_version' => 1], status: 201);
    }

    public function stageIssuance(string $myca, Request $request, MycaService $mycas): JsonResponse
    {
        $validated = $request->validate([
            'issuance_reference' => ['required', 'string', 'max:128'],
            'issuing_authority' => ['required', 'string', 'max:255'],
            'issued_on' => ['required', 'date_format:Y-m-d'],
            'valid_from' => ['required', 'date_format:Y-m-d'],
            'valid_to' => ['required', 'date_format:Y-m-d'],
            'evidence' => ['required', 'file', 'max:10240'],
        ]);

        $record = $mycas->stageIssuance($mycas->find($myca), collect($validated)->except('evidence')->all(), $validated['evidence'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'evidence_artifact_id' => $record->evidence_artifact_id]);
    }

    public function transitionMyca(string $myca, string $transition, Request $request, MycaService $mycas, WorkflowTransitionPipeline $pipeline): JsonResponse
    {
        return $this->transition($mycas->find($myca)->workflowInstance, $transition, $request, $pipeline);
    }
}

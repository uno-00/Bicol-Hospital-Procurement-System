<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use App\Models\ProjectProposal;
use App\Models\ProjectProposalSnapshot;
use App\Models\User;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

final class ProjectProposalSnapshotService
{
    public function __construct(
        private readonly AuditEventRecorder $auditRecorder,
    ) {}

    public function capture(
        ProjectProposal $proposal,
        string $reason,
        int $workflowTransitionId,
        User $actor,
        ?string $requestId,
    ): ProjectProposalSnapshot {
        return DB::transaction(function () use ($proposal, $reason, $workflowTransitionId, $actor, $requestId): ProjectProposalSnapshot {
            $proposal->load(['items', 'yearAmounts', 'planningSections']);

            $snapshotNumber = (int) $proposal->snapshots()->max('snapshot_number') + 1;

            return ProjectProposalSnapshot::query()->create([
                'id' => Ulid::generate()->toString(),
                'project_proposal_id' => $proposal->id,
                'snapshot_number' => $snapshotNumber,
                'reason' => $reason,
                'workflow_transition_id' => $workflowTransitionId,
                'payload' => $this->buildPayload($proposal),
                'created_by' => $actor->id,
            ]);
        });
    }

    /** @return array<string, mixed> */
    private function buildPayload(ProjectProposal $proposal): array
    {
        return [
            'business_number' => $proposal->business_number,
            'title' => $proposal->title,
            'objective' => $proposal->objective,
            'structure_type' => $proposal->structure_type,
            'total_estimated_amount' => $proposal->total_estimated_amount,
            'requires_myca' => $proposal->requires_myca,
            'target_implementation_year' => $proposal->target_implementation_year,
            'record_version' => $proposal->record_version,
            'items' => $proposal->items->map(static fn ($item): array => [
                'line_number' => $item->line_number,
                'title' => $item->title,
                'description' => $item->description,
                'estimated_amount' => $item->estimated_amount,
            ])->all(),
            'year_amounts' => $proposal->yearAmounts->map(static fn ($amount): array => [
                'fiscal_year' => $amount->fiscal_year,
                'amount' => $amount->amount,
            ])->all(),
            'planning_sections' => $proposal->planningSections->map(static fn ($section): array => [
                'section_type' => $section->section_type,
                'content' => $section->content,
                'document_artifact_id' => $section->document_artifact_id,
                'status' => $section->status,
            ])->all(),
        ];
    }
}

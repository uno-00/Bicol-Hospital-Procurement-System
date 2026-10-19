<?php

declare(strict_types=1);

namespace App\Application\MYCA;

use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningAttachmentService;
use App\Application\Policy\NumberGenerator;
use App\Application\Procurement\ProcurementRecords;
use App\Models\MycaRequest;
use App\Models\ProjectProposal;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/**
 * Phase 2.5 (FR-MYCA-001 to FR-MYCA-004). A division requests MYCA for a
 * project flagged as needing one, the Division Head endorses it, and the
 * Budget Officer records the issuance once official evidence exists. BPMS
 * never claims the MYCA was issued by DBM: it records what the evidence shows.
 * The required MYCA fields themselves still need validation (open items 26–27).
 */
final class MycaService
{
    public const WORKFLOW = 'myca.request';

    public const EVIDENCE_KIND = 'myca_issuance';

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementRecords $records,
        private readonly NumberGenerator $numbers,
        private readonly PlanningAttachmentService $attachments,
        private readonly Clock $clock,
    ) {}

    /**
     * @param  array<string, string>  $yearAmounts  fiscal year => amount
     */
    public function create(ProjectProposal $proposal, string $title, array $yearAmounts, string $justification, User $actor, ?string $requestId): MycaRequest
    {
        $this->authorization->authorize($actor, 'myca.request.create', $proposal->office_id, 'myca');

        if (! $proposal->requires_myca) {
            throw new BusinessValidationException('MYCA_NOT_REQUIRED', 'This project is not flagged as needing MYCA.', ['project_proposal_id' => ['Flag the project as multi-year in planning first.']]);
        }

        if (count($yearAmounts) < 2) {
            throw new BusinessValidationException('MYCA_YEARS_REQUIRED', 'A MYCA request covers more than one year.', ['year_amounts' => ['Give the amount for each year.']]);
        }

        return DB::transaction(function () use ($proposal, $title, $yearAmounts, $justification, $actor, $requestId): MycaRequest {
            ksort($yearAmounts);
            $total = array_reduce($yearAmounts, static fn (string $carry, $amount): string => bcadd($carry, ProcurementRecords::money($amount), 2), '0.00');
            $firstYear = (int) array_key_first($yearAmounts);
            $id = Ulid::generate()->toString();
            $instance = $this->records->startWorkflow(self::WORKFLOW, 'myca_request', $id, (int) $proposal->office_id);

            $request = MycaRequest::query()->create([
                'id' => $id,
                'business_number' => $this->numbers->next('myca.request', ['fiscal_year' => (string) $firstYear]),
                'fiscal_year' => $firstYear,
                'office_id' => $proposal->office_id,
                'project_proposal_id' => $proposal->id,
                'title' => $title,
                'total_amount' => $total,
                'year_amounts' => array_map(static fn ($amount): string => ProcurementRecords::money($amount), $yearAmounts),
                'justification' => $justification,
                'workflow_instance_id' => $instance->id,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            $this->records->audit($actor, 'myca.request.created', 'myca_request', $id, $request->office_id, null, ['business_number' => $request->business_number, 'project_proposal_id' => $proposal->id, 'total_amount' => $total], null, $requestId);

            return $request;
        });
    }

    /**
     * Stages the issuance details and evidence; the `record_issuance` transition
     * then checks the evidence and moves the request on.
     *
     * @param  array{issuance_reference: string, issuing_authority: string, issued_on: string, valid_from: string, valid_to: string}  $details
     */
    public function stageIssuance(MycaRequest $request, array $details, UploadedFile $evidence, User $actor, ?string $requestId): MycaRequest
    {
        $this->authorization->authorize($actor, 'myca.record.manage', $request->office_id, 'myca');

        if ($request->workflowInstance->current_state !== 'endorsed') {
            throw new BusinessValidationException('INVALID_TRANSITION', 'The issuance can be recorded only for an endorsed request.', ['myca' => ['The request is '.$request->workflowInstance->current_state.'.']]);
        }

        if ($details['valid_to'] < $details['valid_from']) {
            throw new BusinessValidationException('MYCA_VALIDITY_INVALID', 'The validity window ends before it starts.', ['valid_to' => ['Check the dates.']]);
        }

        return DB::transaction(function () use ($request, $details, $evidence, $actor, $requestId): MycaRequest {
            $attachment = $this->attachments->attachToRecord('myca_request', $request->id, self::EVIDENCE_KIND, null, (int) $request->office_id, $evidence, $actor, $requestId);
            $locked = MycaRequest::query()->whereKey($request->id)->lockForUpdate()->firstOrFail();
            $locked->fill([...$details, 'evidence_artifact_id' => $attachment->document_artifact_id])->save();
            $this->records->audit($actor, 'myca.issuance.staged', 'myca_request', $locked->id, $locked->office_id, null, [...$details, 'evidence_artifact_id' => $attachment->document_artifact_id], null, $requestId);

            return $locked;
        });
    }

    /** Problems with the staged issuance; empty when it can be recorded. @return list<string> */
    public function issuanceProblems(MycaRequest $request): array
    {
        $problems = [];

        foreach (['issuance_reference', 'issuing_authority', 'issued_on', 'valid_from', 'valid_to'] as $field) {
            if ($request->{$field} === null || $request->{$field} === '') {
                $problems[] = 'The '.str_replace('_', ' ', $field).' is missing.';
            }
        }

        if (! $this->attachments->isUsable($request->evidence_artifact_id)) {
            $problems[] = 'Attach the official MYCA evidence (a clean, unrejected file).';
        }

        return $problems;
    }

    /** The recorded MYCA covering this project on a given date, if any. */
    public function validFor(string $proposalId, ?\DateTimeInterface $on = null): ?MycaRequest
    {
        $date = ($on ?? $this->clock->now())->format('Y-m-d');

        return MycaRequest::query()
            ->where('project_proposal_id', $proposalId)
            ->whereHas('workflowInstance', static fn ($query) => $query->where('current_state', 'issued_recorded'))
            ->where('valid_from', '<=', $date)
            ->where('valid_to', '>=', $date)
            ->latest('issuance_recorded_at')
            ->first();
    }

    public function markRecorded(MycaRequest $request, User $actor): void
    {
        $request->issuance_recorded_by = $actor->id;
        $request->issuance_recorded_at = $this->clock->now();
        $request->record_version = (int) $request->record_version + 1;
        $request->save();
    }

    public function find(string $id): MycaRequest
    {
        return MycaRequest::query()->with('workflowInstance.definition')->findOrFail($id);
    }
}

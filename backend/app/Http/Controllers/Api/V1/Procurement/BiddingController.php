<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Procurement;

use App\Application\Bidding\AwardService;
use App\Application\Bidding\BidOpeningService;
use App\Application\Bidding\BidSubmissionService;
use App\Application\Bidding\EvaluationService;
use App\Application\Contract\ContractService;
use App\Application\Contract\NoticeRecordsService;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Http\Controllers\Api\V1\Concerns\RunsTransitions;
use App\Http\Controllers\Controller;
use App\Models\Award;
use App\Models\BidProtest;
use App\Models\BidSubmission;
use App\Models\PostQualification;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Phase 3: opening, evaluation, post-qualification, protests, award and contract. */
final class BiddingController extends Controller
{
    use RunsTransitions;

    /* ------------------------------------------------------- Opening */

    public function closeIntake(string $activity, Request $request, ProcurementActivityService $activities, BidOpeningService $openings): JsonResponse
    {
        $opening = $openings->closeIntake($activities->find($activity), $this->user($request), $this->requestId($request));

        return ApiResponse::data(['intake_closed_at' => $opening->intake_closed_at->toIso8601String(), 'received_count' => $opening->received_count]);
    }

    public function attendance(string $activity, Request $request, ProcurementActivityService $activities, BidOpeningService $openings): JsonResponse
    {
        $validated = $request->validate(['user_email' => ['required', 'email', 'exists:users,email'], 'present' => ['required', 'boolean'], 'note' => ['nullable', 'string', 'max:500']]);
        $userId = (int) \App\Models\User::query()->where('email', $validated['user_email'])->value('id');
        $openings->recordAttendance($activities->find($activity), $userId, (bool) $validated['present'], $validated['note'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['recorded' => true], status: 201);
    }

    public function observer(string $activity, Request $request, ProcurementActivityService $activities, BidOpeningService $openings): JsonResponse
    {
        $validated = $request->validate(['name' => ['required', 'string', 'max:255'], 'organization' => ['required', 'string', 'max:255'], 'kind' => ['required', 'string', 'in:cso,coa,private_sector,professional']]);
        $openings->recordObserver($activities->find($activity), $validated['name'], $validated['organization'], $validated['kind'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['recorded' => true], status: 201);
    }

    public function video(string $activity, Request $request, ProcurementActivityService $activities, BidOpeningService $openings): JsonResponse
    {
        $validated = $request->validate(['reference' => ['required', 'string', 'max:500']]);
        $openings->recordVideo($activities->find($activity), $validated['reference'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['recorded' => true]);
    }

    public function supersedeOpeningRecord(string $activity, Request $request, ProcurementActivityService $activities, BidOpeningService $openings): JsonResponse
    {
        $validated = $request->validate(['corrections' => ['required', 'array', 'min:1'], 'corrections.*' => ['numeric', 'min:0'], 'reason' => ['required', 'string', 'max:2000']]);
        $record = $openings->supersedeRecord($activities->find($activity), $validated['corrections'], $validated['reason'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['version' => $record->version, 'content_hash' => $record->content_hash], status: 201);
    }

    public function contents(string $submission, Request $request, BidSubmissionService $submissions): JsonResponse
    {
        return ApiResponse::data($submissions->contents(BidSubmission::query()->findOrFail($submission), $this->user($request), $this->requestId($request)));
    }

    public function file(string $submission, int $file, Request $request, BidSubmissionService $submissions): Response
    {
        $result = $submissions->file(BidSubmission::query()->findOrFail($submission), $file, $this->user($request), $this->requestId($request));

        return response($result['contents'], 200, [
            'Content-Type' => 'application/octet-stream',
            'Content-Disposition' => 'attachment; filename="'.addcslashes($result['name'], '"\\').'"',
            'Cache-Control' => 'no-store',
        ]);
    }

    /* ---------------------------------------------------- Evaluation */

    public function evaluate(string $activity, string $submission, Request $request, ProcurementActivityService $activities, EvaluationService $evaluations): JsonResponse
    {
        $validated = $request->validate([
            'kind' => ['required', 'string', 'in:completeness,eligibility,technical,financial'],
            'result' => ['required', 'string', 'max:24'],
            'data' => ['sometimes', 'array'],
            'reason' => ['nullable', 'string', 'max:2000'],
        ]);

        $entry = $evaluations->record($activities->find($activity), BidSubmission::query()->findOrFail($submission), $validated['kind'], $validated['result'], $validated['data'] ?? [], $validated['reason'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $entry->id, 'version' => $entry->version], status: 201);
    }

    public function abstract(string $activity, Request $request, ProcurementActivityService $activities, EvaluationService $evaluations): JsonResponse
    {
        $abstract = $evaluations->generateAbstract($activities->find($activity), $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $abstract->id, 'business_number' => $abstract->business_number, 'content_hash' => $abstract->content_hash], status: 201);
    }

    public function ranking(string $activity, Request $request, ProcurementActivityService $activities, EvaluationService $evaluations): JsonResponse
    {
        $validated = $request->validate(['submission_ids' => ['required', 'array', 'min:1'], 'submission_ids.*' => ['string', 'size:26'], 'reason' => ['nullable', 'string', 'max:2000']]);
        $ranking = $evaluations->recordRanking($activities->find($activity), $validated['submission_ids'], $validated['reason'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['version' => $ranking->version, 'entries' => $ranking->entries], status: 201);
    }

    public function postQualFindings(string $postQual, Request $request, EvaluationService $evaluations): JsonResponse
    {
        $validated = $request->validate(['findings' => ['required', 'array', 'min:1']]);
        $row = $evaluations->recordFindings(PostQualification::query()->findOrFail($postQual), $validated['findings'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'status' => $row->status]);
    }

    public function postQualDecision(string $postQual, Request $request, EvaluationService $evaluations): JsonResponse
    {
        $validated = $request->validate(['decision' => ['required', 'in:pass,fail'], 'reason' => ['nullable', 'string', 'max:2000']]);
        $row = $evaluations->decidePostQualification(PostQualification::query()->findOrFail($postQual), $validated['decision'], $validated['reason'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'status' => $row->status]);
    }

    /* ------------------------------------------------ Protest, award */

    public function protest(string $activity, Request $request, ProcurementActivityService $activities, AwardService $awards): JsonResponse
    {
        $validated = $request->validate([
            'kind' => ['required', 'in:motion_for_reconsideration,protest'],
            'supplier_id' => ['nullable', 'integer', 'exists:suppliers,id'],
            'contested_decision' => ['required', 'string', 'max:500'],
            'grounds' => ['required', 'string', 'max:20000'],
            'notified_on' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $protest = $awards->fileProtest($activities->find($activity), $validated['kind'], $validated['supplier_id'] ?? null, $validated['contested_decision'], $validated['grounds'], $this->user($request), $this->requestId($request), $validated['notified_on'] ?? null);

        return ApiResponse::data(['id' => $protest->id, 'business_number' => $protest->business_number], status: 201);
    }

    public function resolveProtest(string $protest, Request $request, AwardService $awards): JsonResponse
    {
        $validated = $request->validate(['decision' => ['required', 'in:granted,denied'], 'reason' => ['required', 'string', 'max:2000']]);
        $row = $awards->resolveProtest(BidProtest::query()->findOrFail($protest), $validated['decision'], $validated['reason'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'status' => $row->status]);
    }

    public function resolution(string $activity, Request $request, ProcurementActivityService $activities, AwardService $awards): JsonResponse
    {
        $validated = $request->validate([
            'resolution_number' => ['required_without:bac_resolution_id', 'nullable', 'string', 'max:64'],
            'bac_resolution_id' => ['nullable', 'string', 'size:26'],
            'resolution_date' => ['required', 'date_format:Y-m-d'],
            'summary' => ['required', 'string', 'max:20000'],
        ]);
        $award = $awards->recordResolution($activities->find($activity), (string) ($validated['resolution_number'] ?? ''), $validated['resolution_date'], $validated['summary'], $this->user($request), $this->requestId($request), $validated['bac_resolution_id'] ?? null);

        return ApiResponse::data(['id' => $award->id, 'amount' => (string) $award->amount, 'supplier_id' => $award->supplier_id], status: 201);
    }

    public function conflictCheck(string $award, Request $request, AwardService $awards): JsonResponse
    {
        $validated = $request->validate(['items' => ['required', 'array', 'min:1'], 'items.*.item' => ['required', 'string', 'max:500'], 'items.*.answer' => ['required', 'in:clear,flagged,not_applicable'], 'items.*.note' => ['nullable', 'string', 'max:2000']]);
        $row = $awards->recordConflictCheck(Award::query()->findOrFail($award), $validated['items'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id]);
    }

    /* ------------------------------------------------------ Contract */

    public function createContract(string $activity, Request $request, ProcurementActivityService $activities, ContractService $contracts): JsonResponse
    {
        $validated = $request->validate(['title' => ['sometimes', 'string', 'max:255'], 'terms' => ['sometimes', 'string', 'max:50000'], 'delivery_period' => ['sometimes', 'string', 'max:255']]);
        $contract = $contracts->create($activities->find($activity), $validated, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $contract->id, 'business_number' => $contract->business_number, 'signature_ladder' => $contract->signature_ladder, 'record_version' => $contract->record_version], status: 201);
    }

    public function updateContract(string $contract, Request $request, ContractService $contracts): JsonResponse
    {
        $validated = $request->validate(['title' => ['sometimes', 'string', 'max:255'], 'terms' => ['sometimes', 'string', 'max:50000'], 'delivery_period' => ['sometimes', 'string', 'max:255']]);
        $record = $contracts->update($contracts->find($contract), $validated, $this->user($request), $request->header('If-Match'), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'record_version' => $record->record_version]);
    }

    public function observerInvitation(string $activity, Request $request, ProcurementActivityService $activities, BidOpeningService $openings): JsonResponse
    {
        $validated = $request->validate([
            'kind' => ['required', 'in:'.implode(',', BidOpeningService::INVITATION_KINDS)],
            'name' => ['required', 'string', 'max:255'],
            'organization' => ['required', 'string', 'max:255'],
            'invited_on' => ['required', 'date_format:Y-m-d'],
            'reference' => ['required', 'string', 'max:128'],
        ]);
        $row = $openings->inviteObserver($activities->find($activity), $validated['kind'], $validated['name'], $validated['organization'], $validated['invited_on'], $validated['reference'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => (string) $row->id], status: 201);
    }

    public function noaReceipt(string $award, Request $request, NoticeRecordsService $notices): JsonResponse
    {
        $validated = $request->validate(['received_by' => ['required', 'string', 'max:255'], 'received_on' => ['required', 'date_format:Y-m-d']]);
        $row = $notices->recordNoaReceipt(Award::query()->findOrFail($award), $validated['received_by'], $validated['received_on'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id]);
    }

    public function awardPosting(string $award, Request $request, NoticeRecordsService $notices): JsonResponse
    {
        $validated = $request->validate(['reference' => ['required', 'string', 'max:128']]);
        $row = $notices->recordAwardPosting(Award::query()->findOrFail($award), $validated['reference'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id]);
    }

    public function ntpReceipt(string $contract, Request $request, ContractService $contracts, NoticeRecordsService $notices): JsonResponse
    {
        $validated = $request->validate(['received_by' => ['required', 'string', 'max:255'], 'received_on' => ['required', 'date_format:Y-m-d']]);
        $row = $notices->recordNtpReceipt($contracts->find($contract), $validated['received_by'], $validated['received_on'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id]);
    }

    public function contractPosting(string $contract, Request $request, ContractService $contracts, NoticeRecordsService $notices): JsonResponse
    {
        $validated = $request->validate(['reference' => ['required', 'string', 'max:128']]);
        $row = $notices->recordContractPosting($contracts->find($contract), $validated['reference'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id]);
    }

    public function legalReview(string $contract, Request $request, ContractService $contracts): JsonResponse
    {
        $validated = $request->validate(['remarks' => ['required', 'string', 'max:2000']]);
        $record = $contracts->recordLegalReview($contracts->find($contract), $validated['remarks'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'status' => $record->status]);
    }

    public function sign(string $contract, Request $request, ContractService $contracts, WorkflowTransitionPipeline $pipeline): JsonResponse
    {
        $validated = $request->validate(['signatory_role' => ['required', 'string', 'max:64'], 'signatory_name' => ['required', 'string', 'max:255'], 'evidence_reference' => ['nullable', 'string', 'max:500']]);
        $record = $contracts->sign($contracts->find($contract), $validated['signatory_role'], $validated['signatory_name'], $validated['evidence_reference'] ?? '', $this->user($request), $this->requestId($request), $pipeline);

        return ApiResponse::data(['id' => $record->id, 'status' => $record->status, 'content_hash' => $record->content_hash]);
    }

    public function security(string $contract, Request $request, ContractService $contracts): JsonResponse
    {
        $validated = $request->validate(['form' => ['required', 'string', 'max:64'], 'amount' => ['required', 'numeric', 'min:0'], 'reference' => ['required', 'string', 'max:128']]);
        $record = $contracts->recordSecurity($contracts->find($contract), $validated['form'], (string) $validated['amount'], $validated['reference'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id], status: 201);
    }

    public function validateSecurity(string $contract, Request $request, ContractService $contracts): JsonResponse
    {
        $record = $contracts->validateSecurity($contracts->find($contract), $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'validated' => true]);
    }
}

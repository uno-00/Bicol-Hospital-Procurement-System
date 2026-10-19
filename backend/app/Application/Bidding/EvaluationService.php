<?php

declare(strict_types=1);

namespace App\Application\Bidding;

use App\Application\BAC\BacService;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningContentHasher;
use App\Application\Planning\PlanningPolicyReader;
use App\Application\Policy\NumberGenerator;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Procurement\ProcurementRecords;
use App\Models\BidAbstract;
use App\Models\BidEvaluationEntry;
use App\Models\BidRanking;
use App\Models\BidSubmission;
use App\Models\PostQualification;
use App\Models\ProcurementActivity;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Exceptions\ForbiddenApiException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

/**
 * FR-BID-005 to FR-BID-008. Findings per opened bid are append-only entries
 * by kind; a correction is a new version with a reason (bidding.evaluation.correct).
 * Technical and financial results are recorded only by assigned TWG
 * evaluators. Eligibility is confirmed by a person, never by the system.
 * The ranking is recorded by the BAC under the configured evaluation method
 * (policy bidding.evaluation_method); the system only checks that every
 * ranked bid is responsive. Post-qualification failure moves to the
 * next-ranked bidder; it never jumps to an award.
 */
final class EvaluationService
{
    public const METHOD_POLICY = 'bidding.evaluation_method';

    /** kind => [permission, allowed results] */
    private const KINDS = [
        'completeness' => ['bidding.completeness.record', ['complete', 'incomplete']],
        'eligibility' => ['bidding.eligibility.confirm', ['eligible', 'ineligible']],
        'technical' => ['bidding.evaluation.record', ['pass', 'fail']],
        'financial' => ['bidding.evaluation.record', ['pass', 'fail']],
    ];

    private const RESPONSIVE = ['completeness' => 'complete', 'eligibility' => 'eligible', 'technical' => 'pass', 'financial' => 'pass'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementActivityService $activities,
        private readonly BacService $bac,
        private readonly PlanningPolicyReader $policies,
        private readonly PlanningContentHasher $hasher,
        private readonly NumberGenerator $numbers,
        private readonly ProcurementRecords $records,
        private readonly Clock $clock,
    ) {}

    /** @param  array<string, mixed>  $data */
    public function record(ProcurementActivity $activity, BidSubmission $submission, string $kind, string $result, array $data, ?string $reason, User $actor, ?string $requestId): BidEvaluationEntry
    {
        [$permission, $results] = self::KINDS[$kind] ?? throw new BusinessValidationException('EVALUATION_KIND_UNKNOWN', 'Unknown evaluation kind.', ['kind' => array_keys(self::KINDS)]);
        $this->authorization->authorize($actor, $permission, $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['evaluating']);

        if ($submission->procurement_activity_id !== $activity->id || $submission->opened_at === null) {
            throw new BusinessValidationException('EVALUATION_BID_INVALID', 'Only bids opened in this activity are evaluated.', ['submission' => ['Not an opened bid of this activity.']]);
        }

        if (! in_array($result, $results, true)) {
            throw new BusinessValidationException('EVALUATION_RESULT_INVALID', 'Unknown result for '.$kind.'.', ['result' => $results]);
        }

        if (in_array($kind, ['technical', 'financial'], true) && ! $this->bac->isAssigned($activity, $actor)) {
            throw new ForbiddenApiException('NOT_ASSIGNED', 'Only TWG members assigned to this activity record technical and financial results.');
        }

        if ($kind === 'financial') {
            if (! isset($data['calculated_amount']) || ! is_numeric($data['calculated_amount'])) {
                throw new BusinessValidationException('CALCULATED_AMOUNT_REQUIRED', 'The financial evaluation records the calculated bid amount.', ['data.calculated_amount' => ['Give the amount after arithmetic corrections.']]);
            }

            $data['calculated_amount'] = bcadd((string) $data['calculated_amount'], '0', 2);
            $data['amount_as_read'] = (string) $submission->amount_as_read;
        }

        if ($result !== self::RESPONSIVE[$kind] && trim((string) ($data['notes'] ?? $reason ?? '')) === '') {
            throw new BusinessValidationException('EVALUATION_NOTE_REQUIRED', 'A negative finding needs its grounds.', ['notes' => ['State the grounds.']]);
        }

        return DB::transaction(function () use ($activity, $submission, $kind, $result, $data, $reason, $actor, $requestId): BidEvaluationEntry {
            $latest = BidEvaluationEntry::query()->where('bid_submission_id', $submission->id)->where('kind', $kind)->orderByDesc('version')->lockForUpdate()->first();

            if ($latest !== null) {
                $this->authorization->authorize($actor, 'bidding.evaluation.correct', $activity->office_id, 'bidding');

                if (trim((string) $reason) === '') {
                    throw new BusinessValidationException('REASON_REQUIRED', 'Correcting a recorded finding needs a reason.', ['reason' => ['Say why the finding changes.']]);
                }
            }

            $entry = BidEvaluationEntry::query()->create([
                'id' => Ulid::generate()->toString(), 'procurement_activity_id' => $activity->id, 'bid_submission_id' => $submission->id, 'kind' => $kind, 'result' => $result,
                'data' => $data, 'version' => ($latest?->version ?? 0) + 1, 'supersedes_id' => $latest?->id, 'reason' => $reason, 'recorded_by' => $actor->id, 'recorded_at' => $this->clock->now(),
            ]);
            $this->records->audit($actor, 'bidding.evaluation.'.($latest === null ? 'recorded' : 'corrected'), 'procurement_activity', $activity->id, $activity->office_id, $latest === null ? null : ['result' => $latest->result, 'version' => $latest->version], ['submission_id' => $submission->id, 'kind' => $kind, 'result' => $result, 'version' => $entry->version], $reason, $requestId);

            return $entry;
        });
    }

    /** @return array<string, BidEvaluationEntry> kind => latest entry */
    public function latest(BidSubmission $submission): array
    {
        $entries = [];

        foreach (BidEvaluationEntry::query()->where('bid_submission_id', $submission->id)->orderBy('version')->get() as $entry) {
            $entries[$entry->kind] = $entry;
        }

        return $entries;
    }

    public function isResponsive(BidSubmission $submission): bool
    {
        $latest = $this->latest($submission);

        foreach (self::RESPONSIVE as $kind => $expected) {
            if (($latest[$kind] ?? null)?->result !== $expected) {
                return false;
            }
        }

        return true;
    }

    public function calculatedAmount(BidSubmission $submission): ?string
    {
        return $this->latest($submission)['financial']?->data['calculated_amount'] ?? null;
    }

    /** FR-BID-007 output: the Abstract of Bids, frozen with a hash. */
    public function generateAbstract(ProcurementActivity $activity, User $actor, ?string $requestId): BidAbstract
    {
        $this->authorization->authorize($actor, 'bidding.abstract.generate', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['evaluating']);

        return DB::transaction(function () use ($activity, $actor, $requestId): BidAbstract {
            $bids = [];

            foreach ($this->opened($activity) as $submission) {
                $bids[] = [
                    'submission_id' => $submission->id,
                    'receipt_number' => $submission->receipt_number,
                    'supplier_id' => $submission->supplier_id,
                    'amount_as_read' => (string) $submission->amount_as_read,
                    'findings' => array_map(static fn (BidEvaluationEntry $e): array => ['result' => $e->result, 'version' => $e->version, 'data' => $e->data], $this->latest($submission)),
                    'responsive' => $this->isResponsive($submission),
                ];
            }

            $content = ['activity' => $activity->business_number, 'abc' => (string) $activity->abc, 'bids' => $bids];
            $abstract = BidAbstract::query()->create([
                'id' => Ulid::generate()->toString(), 'procurement_activity_id' => $activity->id,
                'business_number' => $this->numbers->next('bidding.abstract', ['fiscal_year' => (string) $activity->fiscal_year]),
                'content' => $content, 'content_hash' => $this->hasher->hash($content), 'generated_by' => $actor->id, 'generated_at' => $this->clock->now(),
            ]);
            $this->records->audit($actor, 'bidding.abstract.generated', 'procurement_activity', $activity->id, $activity->office_id, null, ['abstract' => $abstract->business_number, 'content_hash' => $abstract->content_hash], null, $requestId);

            return $abstract;
        });
    }

    /** @param  list<string>  $submissionIds  in rank order */
    public function recordRanking(ProcurementActivity $activity, array $submissionIds, ?string $reason, User $actor, ?string $requestId): BidRanking
    {
        $this->authorization->authorize($actor, 'bidding.ranking.record', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['evaluating']);
        $method = $this->policies->activeVersion(self::METHOD_POLICY);

        if ($method === null) {
            throw new BusinessValidationException('EVALUATION_METHOD_NOT_CONFIGURED', 'The evaluation and ranking method is not configured and legally validated yet (FR-BID-007).', ['ranking' => ['Ask the BAC Secretariat to configure it.']]);
        }

        $responsive = collect($this->opened($activity))->filter(fn (BidSubmission $s): bool => $this->isResponsive($s))->keyBy('id');

        if ($submissionIds === [] || count(array_unique($submissionIds)) !== count($submissionIds)) {
            throw new BusinessValidationException('RANKING_INVALID', 'List each ranked bid once.', ['submission_ids' => ['Duplicate or empty list.']]);
        }

        foreach ($submissionIds as $id) {
            if (! $responsive->has($id)) {
                throw new BusinessValidationException('RANKING_NOT_RESPONSIVE', 'Only responsive bids (complete, eligible, passed) can be ranked.', ['submission_ids' => [$id.' is not responsive.']]);
            }
        }

        if (count($submissionIds) !== $responsive->count()) {
            throw new BusinessValidationException('RANKING_INCOMPLETE', 'Rank every responsive bid.', ['submission_ids' => ['Some responsive bids are missing.']]);
        }

        return DB::transaction(function () use ($activity, $submissionIds, $reason, $actor, $requestId, $method): BidRanking {
            $version = (int) BidRanking::query()->where('procurement_activity_id', $activity->id)->lockForUpdate()->max('version') + 1;

            if ($version > 1 && trim((string) $reason) === '') {
                throw new BusinessValidationException('REASON_REQUIRED', 'Re-recording the ranking needs a reason.', ['reason' => ['Say why the ranking changes.']]);
            }

            $entries = [];

            foreach (array_values($submissionIds) as $index => $id) {
                $submission = BidSubmission::query()->findOrFail($id);
                $entries[] = ['rank' => $index + 1, 'submission_id' => $id, 'supplier_id' => $submission->supplier_id, 'calculated_amount' => $this->calculatedAmount($submission)];
            }

            $ranking = BidRanking::query()->create([
                'procurement_activity_id' => $activity->id, 'version' => $version, 'entries' => $entries, 'legal_policy_version_id' => $method->id,
                'reason' => $reason, 'recorded_by' => $actor->id, 'recorded_at' => $this->clock->now(),
            ]);
            $this->records->audit($actor, 'bidding.ranking.recorded', 'procurement_activity', $activity->id, $activity->office_id, null, ['version' => $version, 'entries' => $entries, 'method' => $method->legal_source], $reason, $requestId);

            return $ranking;
        });
    }

    public function latestRanking(ProcurementActivity $activity): ?BidRanking
    {
        return BidRanking::query()->where('procurement_activity_id', $activity->id)->orderByDesc('version')->first();
    }

    /** @return list<string> */
    public function rankingProblems(ProcurementActivity $activity): array
    {
        $problems = [];

        if ($this->policies->activeVersion(self::METHOD_POLICY) === null) {
            $problems[] = 'The evaluation and ranking method is not configured (FR-BID-007).';
        }

        $ranking = $this->latestRanking($activity);
        $abstract = BidAbstract::query()->where('procurement_activity_id', $activity->id)->latest('generated_at')->first();
        $lastFinding = BidEvaluationEntry::query()->where('procurement_activity_id', $activity->id)->max('recorded_at');

        if ($abstract === null) {
            $problems[] = 'Generate the Abstract of Bids.';
        } elseif ($lastFinding !== null && $abstract->generated_at->lt(\Carbon\Carbon::parse($lastFinding))) {
            $problems[] = 'A finding changed after the Abstract of Bids; generate it again.';
        }

        if ($ranking === null) {
            $problems[] = 'Record the ranking of the responsive bids.';
        } elseif ($lastFinding !== null && $ranking->recorded_at->lt(\Carbon\Carbon::parse($lastFinding))) {
            $problems[] = 'A finding changed after the ranking; record the ranking again.';
        }

        return $problems;
    }

    /* ------------------------------------------- Post-qualification */

    /** Starts post-qualification of the next bidder in the ranking not yet post-qualified. */
    public function startNextPostQualification(ProcurementActivity $activity): ?PostQualification
    {
        $ranking = $this->latestRanking($activity);

        foreach ($ranking?->entries ?? [] as $entry) {
            if (PostQualification::query()->where('bid_submission_id', $entry['submission_id'])->exists()) {
                continue;
            }

            return PostQualification::query()->create([
                'id' => Ulid::generate()->toString(), 'procurement_activity_id' => $activity->id, 'bid_submission_id' => $entry['submission_id'],
                'rank' => $entry['rank'], 'calculated_amount' => $entry['calculated_amount'], 'status' => 'in_progress', 'record_version' => 1,
            ]);
        }

        return null;
    }

    /** @param  array<string, mixed>  $findings */
    public function recordFindings(PostQualification $postQual, array $findings, User $actor, ?string $requestId): PostQualification
    {
        $activity = ProcurementActivity::query()->findOrFail($postQual->procurement_activity_id);
        $this->authorization->authorize($actor, 'bidding.postqual.conduct', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['post_qualifying']);

        if (! $this->bac->isAssigned($activity, $actor)) {
            throw new ForbiddenApiException('NOT_ASSIGNED', 'Only TWG members assigned to this activity conduct post-qualification.');
        }

        if ($postQual->status !== 'in_progress') {
            throw new BusinessValidationException('POSTQUAL_DECIDED', 'This post-qualification is already decided.', ['post_qualification' => ['Decided.']]);
        }

        return DB::transaction(function () use ($postQual, $findings, $actor, $requestId, $activity): PostQualification {
            $locked = PostQualification::query()->whereKey($postQual->id)->lockForUpdate()->firstOrFail();
            $old = $locked->findings;
            $locked->fill(['findings' => $findings, 'findings_by' => $actor->id, 'findings_at' => $this->clock->now(), 'record_version' => (int) $locked->record_version + 1])->save();
            $this->records->audit($actor, 'bidding.postqual.findings', 'procurement_activity', $activity->id, $activity->office_id, $old === null ? null : ['findings' => $old], ['post_qualification_id' => $locked->id, 'findings' => $findings], null, $requestId);

            return $locked;
        });
    }

    /** pass | fail. A failure starts the next-ranked bidder's post-qualification. */
    public function decidePostQualification(PostQualification $postQual, string $decision, ?string $reason, User $actor, ?string $requestId): PostQualification
    {
        $activity = ProcurementActivity::query()->findOrFail($postQual->procurement_activity_id);
        $this->authorization->authorize($actor, 'bidding.postqual.decide', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['post_qualifying']);

        if (! in_array($decision, ['pass', 'fail'], true)) {
            throw new BusinessValidationException('POSTQUAL_DECISION_UNKNOWN', 'Use pass or fail.', ['decision' => ['pass', 'fail']]);
        }

        if ($decision === 'fail' && trim((string) $reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A failed post-qualification needs its grounds.', ['reason' => ['State the grounds.']]);
        }

        return DB::transaction(function () use ($postQual, $decision, $reason, $actor, $requestId, $activity): PostQualification {
            $locked = PostQualification::query()->whereKey($postQual->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== 'in_progress' || $locked->findings === null) {
                throw new BusinessValidationException('POSTQUAL_NOT_READY', 'Record the post-qualification findings before deciding.', ['post_qualification' => [$locked->status === 'in_progress' ? 'No findings yet.' : 'Already decided.']]);
            }

            $locked->fill(['status' => $decision === 'pass' ? 'passed' : 'failed', 'decided_by' => $actor->id, 'decided_at' => $this->clock->now(), 'decision_reason' => $reason, 'record_version' => (int) $locked->record_version + 1])->save();
            $next = $decision === 'fail' ? $this->startNextPostQualification($activity) : null;
            $this->records->audit($actor, 'bidding.postqual.'.($decision === 'pass' ? 'passed' : 'failed'), 'procurement_activity', $activity->id, $activity->office_id, null, ['post_qualification_id' => $locked->id, 'rank' => $locked->rank, 'next_rank' => $next?->rank], $reason, $requestId);

            return $locked;
        });
    }

    public function passedPostQualification(ProcurementActivity $activity): ?PostQualification
    {
        return PostQualification::query()->where('procurement_activity_id', $activity->id)->where('status', 'passed')->orderBy('rank')->first();
    }

    /** @return list<BidSubmission> */
    private function opened(ProcurementActivity $activity): array
    {
        return BidSubmission::query()->where('procurement_activity_id', $activity->id)->whereNotNull('opened_at')->orderBy('submitted_at')->get()->all();
    }
}

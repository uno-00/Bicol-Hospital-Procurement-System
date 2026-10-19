<?php

declare(strict_types=1);

namespace App\Application\Procurement;

use App\Application\Budget\FinalAppService;
use App\Application\Budget\FinalPpmpService;
use App\Application\Budget\ProcurementLedger;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\MYCA\MycaService;
use App\Application\Planning\PlanningAttachmentService;
use App\Application\Policy\NumberGenerator;
use App\Models\FinalAppItem;
use App\Models\FinalPpmp;
use App\Models\FinalPpmpItem;
use App\Models\ProjectProposal;
use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestLine;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/**
 * FR-PRC-001 to FR-PRC-007. A Purchase Request is raised only from a line
 * of the division's current approved Final PPMP that is in the locked Final
 * APP. The planning fields (item, project, division, fund) are inherited and
 * never edited on the PR. Approval reserves the amount on the division's
 * allocation for the line's fund.
 */
final class PurchaseRequestService
{
    public const WORKFLOW = 'procurement.pr';

    /** States in which a PR still counts against its Final PPMP line. */
    public const ACTIVE_STATES = ['draft', 'submitted', 'endorsed', 'returned', 'approved'];

    private const EDITABLE = ['draft', 'returned'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementRecords $records,
        private readonly NumberGenerator $numbers,
        private readonly FinalAppService $finalApps,
        private readonly ProcurementLedger $ledger,
        private readonly MycaService $myca,
        private readonly PlanningAttachmentService $attachments,
    ) {}

    /**
     * @param  array<string, mixed>  $details  title, purpose, market_study, tor
     * @param  list<array<string, mixed>>  $lines
     */
    public function create(string $finalPpmpItemId, array $details, array $lines, User $actor, ?string $requestId): PurchaseRequest
    {
        $item = FinalPpmpItem::query()->find($finalPpmpItemId);

        if ($item === null) {
            throw new BusinessValidationException('PR_PLAN_LINE_REQUIRED', 'A Purchase Request must start from an approved Final PPMP line.', ['final_ppmp_item_id' => ['Choose a line of an approved Final PPMP.']]);
        }

        $this->authorization->authorize($actor, 'procurement.pr.create', (int) $item->office_id, 'procurement');
        $ppmp = FinalPpmp::query()->findOrFail($item->final_ppmp_id);
        $problems = $this->lineageProblems($item);

        if ($problems !== []) {
            throw new BusinessValidationException('PR_LINEAGE_INVALID', 'A Purchase Request cannot be raised from this line.', ['final_ppmp_item_id' => $problems]);
        }

        return DB::transaction(function () use ($item, $ppmp, $details, $lines, $actor, $requestId): PurchaseRequest {
            $id = Ulid::generate()->toString();
            $instance = $this->records->startWorkflow(self::WORKFLOW, 'purchase_request', $id, (int) $item->office_id);
            $proposal = $item->project_proposal_id === null ? null : ProjectProposal::query()->find($item->project_proposal_id);

            $pr = PurchaseRequest::query()->create([
                'id' => $id,
                'business_number' => $this->numbers->next('procurement.pr', ['fiscal_year' => (string) $ppmp->fiscal_year]),
                'fiscal_year' => $ppmp->fiscal_year,
                'office_id' => $item->office_id,
                'division_id' => $ppmp->office_id,
                'final_ppmp_id' => $ppmp->id,
                'final_ppmp_item_id' => $item->id,
                'project_proposal_id' => $item->project_proposal_id,
                'fund_id' => $item->fund_id,
                'title' => (string) ($details['title'] ?? $item->description),
                'purpose' => (string) ($details['purpose'] ?? ''),
                'category' => $item->category,
                'market_study' => $details['market_study'] ?? null,
                'tor' => $details['tor'] ?? null,
                'myca_request_id' => $proposal !== null && $proposal->requires_myca ? $this->myca->validFor($proposal->id)?->id : null,
                'workflow_instance_id' => $instance->id,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            $this->replaceLines($pr, $lines);
            $this->assertWithinLine($pr);
            $this->records->audit($actor, 'procurement.pr.created', 'purchase_request', $pr->id, $pr->office_id, null, ['business_number' => $pr->business_number, 'final_ppmp_item_id' => $item->id, 'total' => $pr->total], null, $requestId);

            return $this->find($pr->id);
        });
    }

    /**
     * @param  array<string, mixed>  $details
     * @param  list<array<string, mixed>>|null  $lines
     */
    public function update(PurchaseRequest $pr, array $details, ?array $lines, User $actor, ?string $ifMatch, ?string $requestId): PurchaseRequest
    {
        $this->authorization->authorize($actor, 'procurement.pr.update', $pr->office_id, 'procurement');

        return DB::transaction(function () use ($pr, $details, $lines, $actor, $ifMatch, $requestId): PurchaseRequest {
            $locked = PurchaseRequest::query()->with('workflowInstance')->whereKey($pr->id)->lockForUpdate()->firstOrFail();

            if (! in_array($locked->workflowInstance->current_state, self::EDITABLE, true)) {
                throw new BusinessValidationException('PR_NOT_EDITABLE', 'Only a draft or returned Purchase Request can be changed.', ['purchase_request' => ['It is '.$locked->workflowInstance->current_state.'.']]);
            }

            // Inherited planning fields are not accepted here at all.
            $changes = array_intersect_key($details, array_flip(['title', 'purpose', 'market_study', 'tor']));
            $old = [...$locked->only(array_keys($changes)), 'total' => (string) $locked->total];
            $this->records->bump($locked, $ifMatch);
            $locked->fill($changes)->save();

            if ($lines !== null) {
                $this->replaceLines($locked, $lines);
            }

            $this->assertWithinLine($locked);
            $this->records->audit($actor, 'procurement.pr.updated', 'purchase_request', $locked->id, $locked->office_id, $old, [...$changes, 'total' => (string) $locked->total], null, $requestId);

            return $this->find($locked->id);
        });
    }

    public function attachDocument(PurchaseRequest $pr, string $kind, UploadedFile $file, User $actor, ?string $requestId): void
    {
        $permission = $kind === 'tor' ? 'procurement.tor.manage' : ($kind === 'market_study' ? 'procurement.market_study.manage' : 'procurement.pr.update');
        $this->authorization->authorize($actor, $permission, $pr->office_id, 'procurement');
        $this->attachments->attachToRecord('purchase_request', $pr->id, $kind, null, (int) $pr->office_id, $file, $actor, $requestId);
    }

    /**
     * FR-PRC-002: PPMP line → current approved Final PPMP → locked Final APP →
     * project → division → fund. Empty when every link holds.
     *
     * @return list<string>
     */
    public function lineageProblems(FinalPpmpItem $item): array
    {
        $ppmp = FinalPpmp::query()->find($item->final_ppmp_id);

        if ($ppmp === null) {
            return ['The Final PPMP of this line was not found.'];
        }

        $problems = [];
        $current = FinalPpmpService::currentApproved((int) $ppmp->fiscal_year, (int) $ppmp->office_id);

        if ($current === null || $current->id !== $ppmp->id) {
            $problems[] = 'The line is not on the division\'s current approved Final PPMP.';
        }

        $app = FinalAppService::currentLocked((int) $ppmp->fiscal_year);

        if ($app === null) {
            $problems[] = 'There is no locked Final APP for FY '.$ppmp->fiscal_year.'.';
        } elseif (! FinalAppItem::query()->where('final_app_id', $app->id)->where('final_ppmp_item_id', $item->id)->exists()) {
            $problems[] = 'The line is not in the locked Final APP '.$app->business_number.'.';
        }

        if ($item->fund_id === null) {
            $problems[] = 'The line has no fund.';
        }

        if ($item->project_proposal_id !== null && ! ProjectProposal::query()->whereKey($item->project_proposal_id)->exists()) {
            $problems[] = 'The project of this line was not found.';
        }

        return $problems;
    }

    /** Amount still free on the Final PPMP line, leaving out one PR. */
    public function lineRemaining(FinalPpmpItem $item, ?string $exceptPrId = null): string
    {
        $used = PurchaseRequest::query()
            ->where('final_ppmp_item_id', $item->id)
            ->when($exceptPrId !== null, static fn ($query) => $query->whereKeyNot($exceptPrId))
            ->whereHas('workflowInstance', static fn ($query) => $query->whereIn('current_state', self::ACTIVE_STATES))
            ->pluck('total')->all();

        return bcsub(ProcurementRecords::money($item->amount), array_reduce($used, static fn (string $c, $a): string => bcadd($c, (string) $a, 2), '0.00'), 2);
    }

    /** @return list<string> */
    public function planProblems(PurchaseRequest $pr): array
    {
        $problems = [];
        $item = FinalPpmpItem::query()->findOrFail($pr->final_ppmp_item_id);

        if (bccomp(ProcurementRecords::money($pr->total), '0', 2) <= 0) {
            $problems[] = 'The Purchase Request has no amount. Add its line items.';
        }

        $remaining = $this->lineRemaining($item, $pr->id);

        if (bccomp(ProcurementRecords::money($pr->total), $remaining, 2) > 0) {
            $problems[] = sprintf('The total %s is more than the %s left on the Final PPMP line.', number_format((float) $pr->total, 2), number_format((float) $remaining, 2));
        }

        if ($pr->fund_id !== null) {
            $available = bcadd($this->ledger->available((int) $pr->fiscal_year, (int) $pr->division_id, $pr->fund_id), $this->ledger->heldBy('purchase_request_id', $pr->id, [ProcurementLedger::RESERVATION, ProcurementLedger::RESERVATION_RELEASE]), 2);

            if (bccomp(ProcurementRecords::money($pr->total), $available, 2) > 0) {
                $problems[] = sprintf('Only %s remains of the division\'s allocation on this fund.', number_format((float) $available, 2));
            }
        }

        if (trim((string) $pr->purpose) === '') {
            $problems[] = 'State the purpose of the Purchase Request.';
        }

        return $problems;
    }

    /** @return list<string> */
    public function mycaProblems(PurchaseRequest $pr): array
    {
        if ($pr->project_proposal_id === null) {
            return [];
        }

        $proposal = ProjectProposal::query()->find($pr->project_proposal_id);

        if ($proposal === null || ! $proposal->requires_myca) {
            return [];
        }

        return $this->myca->validFor($proposal->id) === null
            ? ['The project needs a Multi-Year Contractual Authority, and no valid MYCA is recorded for it.']
            : [];
    }

    /** Runs inside the approve transition: reserves the PR amount. */
    public function reserve(PurchaseRequest $pr, User $actor): void
    {
        $myca = $this->mycaProblems($pr) === [] && $pr->project_proposal_id !== null ? $this->myca->validFor($pr->project_proposal_id) : null;

        if ($myca !== null && $pr->myca_request_id === null) {
            $pr->myca_request_id = $myca->id;
            $pr->save();
        }

        $this->ledger->post(ProcurementLedger::RESERVATION, (int) $pr->fiscal_year, (string) $pr->fund_id, (int) $pr->division_id, ProcurementRecords::money($pr->total), $pr->business_number.' — reserved on approval', $actor, $pr->id, null);
    }

    public function find(string $id): PurchaseRequest
    {
        return PurchaseRequest::query()->with(['lines', 'workflowInstance.definition'])->findOrFail($id);
    }

    /** @param  list<array<string, mixed>>  $lines */
    private function replaceLines(PurchaseRequest $pr, array $lines): void
    {
        PurchaseRequestLine::query()->where('purchase_request_id', $pr->id)->delete();
        $total = '0.00';

        foreach (array_values($lines) as $index => $line) {
            $quantity = bcadd((string) $line['quantity'], '0', 2);
            $unitCost = bcadd((string) $line['unit_cost'], '0', 4);
            $amount = bcadd(bcmul($quantity, $unitCost, 4), '0', 2);
            $total = bcadd($total, $amount, 2);

            PurchaseRequestLine::query()->create([
                'id' => Ulid::generate()->toString(),
                'purchase_request_id' => $pr->id,
                'line_number' => $index + 1,
                'description' => (string) $line['description'],
                'specification' => (string) ($line['specification'] ?? ''),
                'unit' => (string) ($line['unit'] ?? 'lot'),
                'quantity' => $quantity,
                'unit_cost' => $unitCost,
                'amount' => $amount,
            ]);
        }

        $pr->total = $total;
        $pr->save();
    }

    private function assertWithinLine(PurchaseRequest $pr): void
    {
        $item = FinalPpmpItem::query()->findOrFail($pr->final_ppmp_item_id);
        $remaining = $this->lineRemaining($item, $pr->id);

        if (bccomp(ProcurementRecords::money($pr->total), $remaining, 2) > 0) {
            throw new BusinessValidationException('PR_EXCEEDS_PLAN_LINE', sprintf('The Purchase Request total is more than the %s left on the Final PPMP line.', number_format((float) $remaining, 2)), ['lines' => ['Reduce the quantities or unit costs.']]);
        }
    }
}

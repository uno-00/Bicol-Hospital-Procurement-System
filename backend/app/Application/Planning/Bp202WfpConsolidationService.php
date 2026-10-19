<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\Bp202WfpLineType;
use App\Domain\Planning\IndicativePpmpStatus;
use App\Domain\Planning\PlanLineBuilder;
use App\Models\BudgetCall;
use App\Models\PlanningBp202WfpLine;
use App\Models\PlanningBp202WfpPackage;
use App\Models\ProjectProposal;
use App\Models\ProjectRanking;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

/**
 * FR-PLN-010. Consolidated BP202 and WFP generated from the latest
 * consolidated agency Indicative PPMP. Line rules are PlanLineBuilder's.
 * When the agency PPMP is revised, a new BP202 / WFP version is generated
 * and supersedes the old one; the old version is kept unchanged. Once
 * ranking has started, BP202 / WFP is fixed.
 */
final class Bp202WfpConsolidationService
{
    public function __construct(
        private readonly AuditEventRecorder $auditRecorder,
        private readonly AuthorizationPipeline $authorization,
        private readonly ProposalPlanData $planData,
    ) {}

    public function generate(string $budgetCallId, User $actor, ?string $requestId): PlanningBp202WfpPackage
    {
        $this->authorization->authorize($actor, 'planning.bp202.generate', $this->planData->rootId(), 'planning');

        $agencyPpmp = IndicativePpmpService::currentAgencyVersion($budgetCallId);

        if ($agencyPpmp === null || $agencyPpmp->status !== IndicativePpmpStatus::Consolidated->value) {
            throw new BusinessValidationException(
                'AGENCY_PPMP_NOT_READY',
                'An agency-wide Indicative PPMP must be consolidated before generating BP202 and WFP.',
                ['ppmp' => ['Consolidate the agency Indicative PPMP first.']],
            );
        }

        return DB::transaction(function () use ($budgetCallId, $agencyPpmp, $actor, $requestId): PlanningBp202WfpPackage {
            $budgetCall = BudgetCall::query()->lockForUpdate()->findOrFail($budgetCallId);
            $latest = $this->latestPackage($budgetCallId);

            if ($latest !== null && $latest->source_ppmp_version_id === $agencyPpmp->id) {
                throw new BusinessValidationException(
                    'BP202_WFP_PACKAGE_EXISTS',
                    'BP202 and WFP were already generated from the current agency Indicative PPMP.',
                    ['package' => ['Revise the agency PPMP first to generate a new version.']],
                );
            }

            if ($latest !== null && ProjectRanking::query()->where('budget_call_id', $budgetCallId)->exists()) {
                throw new BusinessValidationException(
                    'BP202_WFP_LOCKED_BY_RANKING',
                    'Projects were already ranked from this BP202 / WFP, so it can no longer change.',
                    ['package' => ['BP202 / WFP is fixed once the ranking round starts.']],
                );
            }

            $agencyPpmp->load('items');

            if ($agencyPpmp->items->isEmpty()) {
                throw new BusinessValidationException(
                    'PPMP_HAS_NO_ITEMS',
                    'The agency Indicative PPMP has no items to consolidate.',
                    ['ppmp' => ['Add approved proposals to the PPMP first.']],
                );
            }

            $ppmpLines = $agencyPpmp->items->map(static fn ($item): array => [
                'id' => $item->id,
                'line_number' => $item->line_number,
                'project_proposal_id' => $item->project_proposal_id,
                'description' => $item->description,
                'office_id' => $item->office_id,
                'category' => $item->category,
                'expense_class' => $item->expense_class ?? 'MOOE',
                'amount' => (string) $item->amount,
                'schedule' => $item->schedule ?? 'Q1',
                'requires_myca' => (bool) $item->requires_myca,
            ])->all();

            $proposals = ProjectProposal::query()
                ->with(['items', 'yearAmounts', 'planningSections', 'budgetCall'])
                ->whereIn('id', array_unique(array_column($ppmpLines, 'project_proposal_id')))
                ->get()
                ->mapWithKeys(fn (ProjectProposal $proposal): array => [$proposal->id => $this->planData->of($proposal)])
                ->all();

            $built = PlanLineBuilder::bp202AndWfp($ppmpLines, $proposals, (int) $budgetCall->fiscal_year);

            $package = PlanningBp202WfpPackage::query()->create([
                'id' => Ulid::generate()->toString(),
                'budget_call_id' => $budgetCallId,
                'source_ppmp_version_id' => $agencyPpmp->id,
                'status' => 'generated',
                'version_number' => ($latest?->version_number ?? 0) + 1,
                'supersedes_package_id' => $latest?->id,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            foreach ($built['bp202'] as $row) {
                $this->createLine($package, Bp202WfpLineType::Bp202, $row['line_number'], $row['line'], $row['current_year_amount'], [
                    'amounts' => $row['amounts'],
                    'category' => $row['line']['category'],
                    'expenseClass' => $row['line']['expense_class'],
                    'officeId' => $row['line']['office_id'],
                    'requiresMyca' => $row['line']['requires_myca'],
                ]);
            }

            foreach ($built['wfp'] as $row) {
                $this->createLine($package, Bp202WfpLineType::Wfp, $row['line_number'], $row['line'], $row['total'], [
                    'quarters' => $row['quarters'],
                    'physicalTargets' => $row['physical_targets'],
                    'expenseClass' => $row['line']['expense_class'],
                    'officeId' => $row['line']['office_id'],
                ]);
            }

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'planning.bp202_wfp.generated',
                entityType: 'planning_bp202_wfp_package',
                entityId: $package->id,
                officeId: $actor->office_id,
                newData: [
                    'budget_call_id' => $budgetCallId,
                    'source_ppmp_version_id' => $agencyPpmp->id,
                    'version_number' => $package->version_number,
                    'supersedes_package_id' => $latest?->id,
                    'totals' => $built['totals'],
                ],
                requestId: $requestId,
            ));

            return $this->find($package->id);
        });
    }

    public function find(string $packageId): PlanningBp202WfpPackage
    {
        return PlanningBp202WfpPackage::query()
            ->with(['lines.projectProposal', 'lines.ppmpItem', 'sourcePpmpVersion', 'budgetCall'])
            ->findOrFail($packageId);
    }

    /** The latest BP202 / WFP version for a Budget Call. */
    public function findForBudgetCall(string $budgetCallId): ?PlanningBp202WfpPackage
    {
        $latest = $this->latestPackage($budgetCallId);

        return $latest === null ? null : $this->find($latest->id);
    }

    private function latestPackage(string $budgetCallId): ?PlanningBp202WfpPackage
    {
        return PlanningBp202WfpPackage::query()
            ->where('budget_call_id', $budgetCallId)
            ->orderByDesc('version_number')
            ->first();
    }

    /**
     * @param  array<string, mixed>  $line
     * @param  array<string, mixed>  $metadata
     */
    private function createLine(PlanningBp202WfpPackage $package, Bp202WfpLineType $type, int $lineNumber, array $line, string $amount, array $metadata): void
    {
        PlanningBp202WfpLine::query()->create([
            'id' => Ulid::generate()->toString(),
            'planning_bp202_wfp_package_id' => $package->id,
            'line_type' => $type->value,
            'line_number' => $lineNumber,
            'indicative_ppmp_item_id' => $line['id'],
            'project_proposal_id' => $line['project_proposal_id'],
            'description' => mb_substr((string) $line['description'], 0, 255),
            'amount' => $amount,
            'currency' => 'PHP',
            'metadata' => $metadata,
        ]);
    }
}

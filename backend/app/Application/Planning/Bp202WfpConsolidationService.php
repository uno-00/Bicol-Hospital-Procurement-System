<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use App\Domain\Planning\Bp202WfpLineType;
use App\Domain\Planning\IndicativePpmpStatus;
use App\Domain\Planning\PpmpScope;
use App\Domain\Planning\PlanningSectionType;
use App\Models\IndicativePpmpVersion;
use App\Models\PlanningBp202WfpLine;
use App\Models\PlanningBp202WfpPackage;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

final class Bp202WfpConsolidationService
{
    public function __construct(
        private readonly AuditEventRecorder $auditRecorder,
    ) {}

    public function generate(string $budgetCallId, User $actor, ?string $requestId): PlanningBp202WfpPackage
    {
        if (PlanningBp202WfpPackage::query()->where('budget_call_id', $budgetCallId)->exists()) {
            throw new BusinessValidationException(
                'BP202_WFP_PACKAGE_EXISTS',
                'A consolidated BP202 and WFP package already exists for this Budget Call.',
                ['package' => ['Use controlled revision when supported.']],
            );
        }

        $agencyPpmp = IndicativePpmpVersion::query()
            ->where('budget_call_id', $budgetCallId)
            ->where('scope', PpmpScope::Agency->value)
            ->first();

        if ($agencyPpmp === null || $agencyPpmp->status !== IndicativePpmpStatus::Consolidated->value) {
            throw new BusinessValidationException(
                'AGENCY_PPMP_NOT_READY',
                'An agency-wide Indicative PPMP must be consolidated before generating BP202 and WFP.',
                ['ppmp' => ['Consolidate the agency Indicative PPMP first.']],
            );
        }

        return DB::transaction(function () use ($budgetCallId, $agencyPpmp, $actor, $requestId): PlanningBp202WfpPackage {
            $agencyPpmp->load([
                'items.projectProposal.yearAmounts',
                'items.projectProposal.planningSections',
            ]);

            if ($agencyPpmp->items->isEmpty()) {
                throw new BusinessValidationException(
                    'PPMP_HAS_NO_ITEMS',
                    'The agency Indicative PPMP has no items to consolidate.',
                    ['ppmp' => ['Add approved proposals to the PPMP first.']],
                );
            }

            $package = PlanningBp202WfpPackage::query()->create([
                'id' => Ulid::generate()->toString(),
                'budget_call_id' => $budgetCallId,
                'source_ppmp_version_id' => $agencyPpmp->id,
                'status' => 'generated',
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            $bp202Line = 0;
            $wfpLine = 0;
            $processedWfpKeys = [];

            foreach ($agencyPpmp->items as $ppmpItem) {
                $bp202Line++;
                PlanningBp202WfpLine::query()->create([
                    'id' => Ulid::generate()->toString(),
                    'planning_bp202_wfp_package_id' => $package->id,
                    'line_type' => Bp202WfpLineType::Bp202->value,
                    'line_number' => $bp202Line,
                    'indicative_ppmp_item_id' => $ppmpItem->id,
                    'project_proposal_id' => $ppmpItem->project_proposal_id,
                    'description' => $ppmpItem->description,
                    'amount' => $ppmpItem->amount,
                    'currency' => $ppmpItem->currency,
                ]);

                $proposal = $ppmpItem->projectProposal;

                if ($proposal === null) {
                    continue;
                }

                $wfpSection = $proposal->planningSections
                    ->firstWhere('section_type', PlanningSectionType::Wfp->value);

                foreach ($proposal->yearAmounts as $yearAmount) {
                    $key = $proposal->id.':'.$yearAmount->fiscal_year;

                    if (isset($processedWfpKeys[$key])) {
                        continue;
                    }

                    $wfpLine++;
                    PlanningBp202WfpLine::query()->create([
                        'id' => Ulid::generate()->toString(),
                        'planning_bp202_wfp_package_id' => $package->id,
                        'line_type' => Bp202WfpLineType::Wfp->value,
                        'line_number' => $wfpLine,
                        'indicative_ppmp_item_id' => null,
                        'project_proposal_id' => $proposal->id,
                        'fiscal_year' => $yearAmount->fiscal_year,
                        'description' => sprintf('%s — FY %d', $proposal->title, $yearAmount->fiscal_year),
                        'amount' => $yearAmount->amount,
                        'currency' => $proposal->currency,
                        'metadata' => [
                            'business_number' => $proposal->business_number,
                            'wfp_section' => $wfpSection?->content,
                        ],
                    ]);

                    $processedWfpKeys[$key] = true;
                }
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
                    'bp202_line_count' => $bp202Line,
                    'wfp_line_count' => $wfpLine,
                ],
                requestId: $requestId,
            ));

            return $package->load([
                'lines.projectProposal',
                'lines.ppmpItem',
                'sourcePpmpVersion',
                'budgetCall',
            ]);
        });
    }

    public function find(string $packageId): PlanningBp202WfpPackage
    {
        return PlanningBp202WfpPackage::query()
            ->with(['lines.projectProposal', 'lines.ppmpItem', 'sourcePpmpVersion', 'budgetCall'])
            ->findOrFail($packageId);
    }

    public function findForBudgetCall(string $budgetCallId): ?PlanningBp202WfpPackage
    {
        return PlanningBp202WfpPackage::query()
            ->with(['lines.projectProposal', 'lines.ppmpItem', 'sourcePpmpVersion', 'budgetCall'])
            ->where('budget_call_id', $budgetCallId)
            ->first();
    }
}

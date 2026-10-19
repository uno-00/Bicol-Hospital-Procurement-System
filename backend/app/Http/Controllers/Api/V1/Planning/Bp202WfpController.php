<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\Bp202WfpConsolidationService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class Bp202WfpController extends Controller
{
    public function showForBudgetCall(string $budgetCall, Bp202WfpConsolidationService $service): JsonResponse
    {
        $package = $service->findForBudgetCall($budgetCall);

        if ($package === null) {
            return ApiResponse::data(null);
        }

        return ApiResponse::data($this->packagePayload($package));
    }

    public function generate(string $budgetCall, Request $request, Bp202WfpConsolidationService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $package = $service->generate(
            budgetCallId: $budgetCall,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return ApiResponse::data($this->packagePayload($package), status: 201);
    }

    public function show(string $package, Bp202WfpConsolidationService $service): JsonResponse
    {
        return ApiResponse::data($this->packagePayload($service->find($package)));
    }

    /** @return array<string, mixed> */
    private function packagePayload(\App\Models\PlanningBp202WfpPackage $package): array
    {
        $bp202Lines = $package->lines->where('line_type', 'bp202')->values();
        $wfpLines = $package->lines->where('line_type', 'wfp')->values();

        return [
            'id' => $package->id,
            'budget_call_id' => $package->budget_call_id,
            'source_ppmp_version_id' => $package->source_ppmp_version_id,
            'version_number' => $package->version_number,
            'supersedes_package_id' => $package->supersedes_package_id,
            'status' => $package->status,
            'record_version' => $package->record_version,
            'bp202_lines' => $bp202Lines->map(static fn ($line): array => [
                'id' => $line->id,
                'line_number' => $line->line_number,
                'description' => $line->description,
                'amount' => $line->amount,
                'currency' => $line->currency,
                'indicative_ppmp_item_id' => $line->indicative_ppmp_item_id,
                'project_proposal_id' => $line->project_proposal_id,
                'project_proposal_business_number' => $line->projectProposal?->business_number,
                'metadata' => $line->metadata,
            ])->all(),
            'wfp_lines' => $wfpLines->map(static fn ($line): array => [
                'id' => $line->id,
                'line_number' => $line->line_number,
                'fiscal_year' => $line->fiscal_year,
                'description' => $line->description,
                'amount' => $line->amount,
                'currency' => $line->currency,
                'project_proposal_id' => $line->project_proposal_id,
                'project_proposal_business_number' => $line->projectProposal?->business_number,
                'metadata' => $line->metadata,
            ])->all(),
            'totals' => [
                'bp202_amount' => $bp202Lines->sum('amount'),
                'wfp_amount' => $wfpLines->sum('amount'),
            ],
        ];
    }
}

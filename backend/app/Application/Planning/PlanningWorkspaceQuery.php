<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Identity\OfficeScopeChecker;
use App\Application\Identity\PermissionResolver;
use App\Domain\Planning\PlanLineBuilder;
use App\Models\AppVersion;
use App\Models\AuditEvent;
use App\Models\BudgetCall;
use App\Models\IndicativePpmpVersion;
use App\Models\Office;
use App\Models\PlanningAttachment;
use App\Models\PlanningBp202WfpPackage;
use App\Models\PlanningDbmPackage;
use App\Models\ProjectProposal;
use App\Models\ProjectRanking;
use App\Models\ProposalDiscussionPost;
use App\Models\SelectionDecision;
use App\Models\User;
use DateTimeInterface;
use Illuminate\Support\Collection;

/**
 * Read model for the Phase 1 screens: every Phase 1 record the user may see,
 * shaped like the records the screens already render. Offices are given by
 * code and people by email; the frontend maps both to its own directory.
 * History comes from the audit trail. Nothing here changes data.
 */
final class PlanningWorkspaceQuery
{
    /** @var array<int, string> */
    private array $officeCodes = [];

    /** @var array<int, array{email: string, name: string}> */
    private array $users = [];

    public function __construct(
        private readonly PermissionResolver $permissions,
        private readonly OfficeScopeChecker $scopeChecker,
        private readonly IndicativeAppService $apps,
        private readonly HopeSelectionService $selections,
        private readonly ProposalPlanData $planData,
    ) {}

    /** @return array<string, mixed> */
    public function for(User $actor): array
    {
        $this->officeCodes = Office::query()->pluck('code', 'id')->all();
        $this->users = User::query()->get(['id', 'email', 'name'])
            ->mapWithKeys(static fn (User $user): array => [$user->id => ['email' => $user->email, 'name' => $user->name]])
            ->all();

        $can = fn (string $permission): bool => $this->permissions->hasPermission($actor, $permission);
        $calls = BudgetCall::query()->orderBy('fiscal_year')->orderBy('created_at')->get();
        $fiscalYears = $calls->pluck('fiscal_year', 'id')->all();

        return [
            'user' => ['email' => $actor->email, 'permissions' => $this->permissions->permissionsFor($actor)->pluck('code')->values()->all()],
            'collections' => [
                'budgetCalls' => $can('planning.budget_call.view') ? $calls->map(fn (BudgetCall $call): array => $this->budgetCall($call))->all() : [],
                'proposals' => $can('planning.proposal.view') ? $this->proposals($actor) : [],
                'indicativePpmps' => $can('planning.ppmp.view') ? $this->ppmps($actor, $fiscalYears) : [],
                'bp202Packages' => $can('planning.bp202.view') || $can('planning.bp202.generate') ? $this->bp202Packages($fiscalYears) : [],
                'rankingRounds' => $can('planning.ranking.view') ? $this->rankings($fiscalYears) : [],
                'indicativeApps' => $can('planning.app.view') ? $this->appVersions() : [],
                'dbmPackages' => $can('planning.app.view') ? $this->dbmPackages() : [],
            ],
        ];
    }

    /** @return array<string, mixed> */
    private function budgetCall(BudgetCall $call): array
    {
        $details = $call->details ?? [];
        $instructions = $details['instructions'] ?? array_values(array_filter(array_map('trim', explode("\n", (string) $call->instructions))));

        return [
            'id' => $call->id,
            'status' => $call->status,
            'number' => $call->business_number ?? 'BC-'.$call->fiscal_year,
            'title' => $call->title,
            'fiscalYear' => (int) $call->fiscal_year,
            'opensOn' => $call->opens_on?->format('Y-m-d') ?? $call->opens_at?->format('Y-m-d') ?? '',
            'closesOn' => $call->closes_on?->format('Y-m-d') ?? $call->closes_at?->format('Y-m-d') ?? '',
            'openedAt' => $this->iso($call->opens_at),
            'closedAt' => $this->iso($call->closes_at),
            'instructions' => $instructions,
            'eligibility' => $details['eligibility'] ?? [],
            'instructionsHtml' => $details['instructionsHtml'] ?? null,
            'eligibilityHtml' => $details['eligibilityHtml'] ?? null,
            'createdByName' => $this->creatorName('budget_call', $call->id),
            'documents' => $this->documents('budget_call', $call->id),
            'officeId' => null,
            'recordVersion' => (int) $call->record_version,
            'history' => $this->history('budget_call', $call->id),
            'createdAt' => $this->iso($call->created_at),
            'updatedAt' => $this->iso($call->updated_at),
        ];
    }

    /** @return list<array<string, mixed>> */
    private function proposals(User $actor): array
    {
        return ProjectProposal::query()
            ->with(['items', 'yearAmounts', 'planningSections', 'budgetCall', 'workflowInstance.transitions'])
            ->orderBy('business_number')
            ->get()
            ->filter(fn (ProjectProposal $proposal): bool => $this->scopeChecker->allows($actor, (int) $proposal->office_id))
            ->map(fn (ProjectProposal $proposal): array => $this->proposal($proposal))
            ->values()
            ->all();
    }

    /** @return array<string, mixed> */
    private function proposal(ProjectProposal $proposal): array
    {
        $details = $proposal->details ?? [];
        $data = $this->planData->of($proposal);
        $transitions = $proposal->workflowInstance->transitions->sortBy('occurred_at');
        $at = fn (string $state): ?string => $this->iso($transitions->where('to_state', $state)->last()?->occurred_at);
        $section = fn (string $type): array => (array) ($proposal->planningSections->firstWhere('section_type', $type)?->content ?? []);
        $creator = $this->users[(int) $proposal->created_by] ?? null;

        return [
            'id' => $proposal->id,
            'status' => $proposal->workflowInstance->current_state,
            'number' => $proposal->business_number,
            'budgetCallId' => $proposal->budget_call_id,
            'fiscalYear' => (int) $proposal->budgetCall->fiscal_year,
            'title' => $proposal->title,
            'objective' => (string) $proposal->objective,
            'justification' => (string) ($details['justification'] ?? ''),
            'beneficiaries' => $details['beneficiaries'] ?? null,
            'officeId' => $this->officeCode($proposal->office_id),
            'proponentId' => $creator['email'] ?? null,
            'proponentName' => $creator['name'] ?? '',
            'category' => $data['category'],
            'expenseClasses' => $data['expense_classes'],
            'expenseClass' => $data['expense_class'],
            'structure' => $proposal->structure_type === 'multi_item' ? 'multi' : 'single',
            'lineItems' => $proposal->items->map(fn ($item): array => [
                'id' => (string) $item->id,
                'description' => $item->title,
                'unit' => $item->unit ?? 'lot',
                'quantity' => $item->quantity === null ? 1 : (float) $item->quantity,
                'unitCost' => $item->unit_cost === null ? (string) $item->estimated_amount : (string) $item->unit_cost,
                'amount' => (string) $item->estimated_amount,
                'expenseClass' => $item->expense_class ?? $data['expense_class'],
            ])->all(),
            'estimatedAmount' => (string) $proposal->total_estimated_amount,
            'yearAmounts' => array_map(static fn (array $year): array => ['fiscalYear' => $year['fiscal_year'], 'amount' => $year['amount']], $data['year_amounts']),
            'requiresMyca' => (bool) $proposal->requires_myca,
            'targetQuarter' => $data['target_quarter'],
            'priority' => $details['priority'] ?? 'medium',
            'sections' => [
                'hgdg' => $section('hgdg'),
                'marketScoping' => $section('market_scoping'),
                'tor' => $section('tor'),
                'wfp' => $section('wfp'),
            ],
            'formDetails' => $details['formDetails'] ?? null,
            'documents' => $this->documents('project_proposal', $proposal->id),
            'discussion' => ProposalDiscussionPost::query()
                ->where('project_proposal_id', $proposal->id)
                ->orderBy('created_at')
                ->get()
                ->map(fn (ProposalDiscussionPost $post): array => [
                    'id' => $post->id,
                    'parentId' => $post->parent_id,
                    'authorId' => $this->users[(int) $post->author_id]['email'] ?? '',
                    'authorName' => $this->users[(int) $post->author_id]['name'] ?? '',
                    'authorRole' => (string) $post->author_role,
                    'body' => $post->body,
                    'at' => $this->iso($post->created_at),
                ])->all(),
            'submittedAt' => $at('submitted'),
            'endorsedAt' => $at('endorsed'),
            'approvedAt' => $at('approved'),
            'recordVersion' => (int) $proposal->record_version,
            'workflowRecordVersion' => (int) $proposal->workflowInstance->record_version,
            'sectionVersions' => $proposal->planningSections->mapWithKeys(static fn ($section): array => [$section->section_type => (int) $section->record_version])->all(),
            'history' => $this->history('project_proposal', $proposal->id),
            'createdAt' => $this->iso($proposal->created_at),
            'updatedAt' => $this->iso($proposal->updated_at),
        ];
    }

    /**
     * @param  array<string, int>  $fiscalYears
     *
     * @return list<array<string, mixed>>
     */
    private function ppmps(User $actor, array $fiscalYears): array
    {
        $versions = IndicativePpmpVersion::query()->with(['items.projectProposal', 'supersededBy'])->orderBy('version_number')->get();

        return $versions
            ->filter(fn (IndicativePpmpVersion $version): bool => $version->scope === 'agency' || $this->scopeChecker->allows($actor, (int) $version->office_id))
            ->map(function (IndicativePpmpVersion $version) use ($fiscalYears): array {
                $fy = (int) ($fiscalYears[$version->budget_call_id] ?? 0);
                $code = $this->officeCode($version->office_id);
                $superseded = $version->supersededBy !== null;

                return [
                    'id' => $version->id,
                    'status' => $superseded && $version->status === 'consolidated' ? 'superseded' : $version->status,
                    'number' => 'IPPMP-'.$fy.'-'.($version->scope === 'agency' ? 'AGENCY' : $code),
                    'fiscalYear' => $fy,
                    'budgetCallId' => $version->budget_call_id,
                    'scope' => $version->scope,
                    'divisionId' => $version->scope === 'division' ? $code : null,
                    'officeId' => $version->scope === 'office' ? $code : null,
                    'version' => (int) $version->version_number,
                    'previousVersionId' => $version->supersedes_ppmp_version_id,
                    'revisionReason' => $version->revision_reason,
                    'lines' => $version->items->map(fn ($item): array => [
                        'id' => $item->id,
                        'lineNo' => (int) $item->line_number,
                        'proposalId' => $item->project_proposal_id,
                        'proposalNo' => (string) $item->projectProposal?->business_number,
                        'description' => $item->description,
                        'officeId' => $this->officeCode($item->office_id),
                        'category' => (string) $item->category,
                        'expenseClass' => $item->expense_class ?? 'MOOE',
                        'quantity' => $item->quantity === null ? 1 : (float) $item->quantity,
                        'unit' => $item->unit ?? 'lot',
                        'amount' => (string) $item->amount,
                        'schedule' => $item->schedule ?? 'Q1',
                        'requiresMyca' => (bool) $item->requires_myca,
                        'fundSource' => (string) $item->fund_source,
                    ])->all(),
                    'totalAmount' => number_format((float) $version->items->sum('amount'), 2, '.', ''),
                    'consolidatedAt' => $this->iso($version->consolidated_at),
                    'consolidatedByName' => $this->users[(int) $version->consolidated_by]['name'] ?? null,
                    'supersededAt' => $this->iso($version->supersededBy?->created_at),
                    'createdByName' => $this->users[(int) $version->created_by]['name'] ?? '',
                    'recordVersion' => (int) $version->record_version,
                    'history' => $this->history('indicative_ppmp_version', $version->id),
                    'createdAt' => $this->iso($version->created_at),
                    'updatedAt' => $this->iso($version->updated_at),
                ];
            })
            ->values()
            ->all();
    }

    /**
     * @param  array<string, int>  $fiscalYears
     *
     * @return list<array<string, mixed>>
     */
    private function bp202Packages(array $fiscalYears): array
    {
        $packages = PlanningBp202WfpPackage::query()->with(['lines.projectProposal', 'sourcePpmpVersion'])->orderBy('version_number')->get();
        $superseded = $packages->pluck('supersedes_package_id')->filter()->all();

        return $packages->map(function (PlanningBp202WfpPackage $package) use ($fiscalYears, $superseded): array {
            $fy = (int) ($fiscalYears[$package->budget_call_id] ?? 0);
            $line = fn ($row): array => [
                'id' => $row->id,
                'lineNo' => (int) $row->line_number,
                'proposalId' => $row->project_proposal_id,
                'proposalNo' => (string) $row->projectProposal?->business_number,
                'description' => $row->description,
                'officeId' => $this->officeCode($row->metadata['officeId'] ?? null),
                'expenseClass' => $row->metadata['expenseClass'] ?? 'MOOE',
            ];
            $bp202 = $package->lines->where('line_type', 'bp202')->values();
            $wfp = $package->lines->where('line_type', 'wfp')->values();
            $sum = static fn (Collection $rows, string $class): string => number_format((float) $rows->filter(static fn ($row): bool => ($row->metadata['expenseClass'] ?? 'MOOE') === $class)->sum('amount'), 2, '.', '');

            return [
                'id' => $package->id,
                'status' => in_array($package->id, $superseded, true) ? 'superseded' : 'generated',
                'number' => 'BP202-'.$fy,
                'fiscalYear' => $fy,
                'version' => (int) $package->version_number,
                'sourcePpmpId' => $package->source_ppmp_version_id,
                'sourcePpmpNumber' => 'IPPMP-'.$fy.'-AGENCY',
                'sourcePpmpVersion' => (int) $package->sourcePpmpVersion?->version_number,
                'bp202Lines' => $bp202->map(fn ($row): array => [
                    ...$line($row),
                    'category' => (string) ($row->metadata['category'] ?? ''),
                    'amounts' => $row->metadata['amounts'] ?? [],
                    'currentYearAmount' => (string) $row->amount,
                    'requiresMyca' => (bool) ($row->metadata['requiresMyca'] ?? false),
                ])->all(),
                'wfpLines' => $wfp->map(fn ($row): array => [
                    ...$line($row),
                    'quarters' => $row->metadata['quarters'] ?? [],
                    'total' => (string) $row->amount,
                    'physicalTargets' => (string) ($row->metadata['physicalTargets'] ?? ''),
                ])->all(),
                'totals' => ['mooe' => $sum($bp202, 'MOOE'), 'co' => $sum($bp202, 'CO'), 'total' => number_format((float) $bp202->sum('amount'), 2, '.', '')],
                'generatedAt' => $this->iso($package->created_at),
                'generatedByName' => $this->users[(int) $package->created_by]['name'] ?? '',
                'officeId' => null,
                'history' => $this->history('planning_bp202_wfp_package', $package->id),
                'createdAt' => $this->iso($package->created_at),
                'updatedAt' => $this->iso($package->updated_at),
            ];
        })->all();
    }

    /**
     * @param  array<string, int>  $fiscalYears
     *
     * @return list<array<string, mixed>>
     */
    private function rankings(array $fiscalYears): array
    {
        return ProjectRanking::query()->with(['entries.projectProposal', 'policyVersion'])->orderBy('created_at')->get()
            ->map(function (ProjectRanking $ranking) use ($fiscalYears): array {
                $fy = (int) ($fiscalYears[$ranking->budget_call_id] ?? 0);
                $current = $this->selections->currentDecisions($ranking);
                $allDecided = $ranking->entries->isNotEmpty() && $ranking->entries->every(static fn ($entry): bool => $current->has($entry->project_proposal_id));
                $lastDecision = $current->sortBy('decided_at')->last();
                $selected = $current->filter(static fn (SelectionDecision $decision): bool => $decision->decision === 'selected');
                $status = $ranking->status === 'draft' ? 'scoring' : ($allDecided ? 'selection_recorded' : 'completed');

                return [
                    'id' => $ranking->id,
                    'status' => $status,
                    'number' => 'RR-'.$fy.'-01',
                    'title' => 'Project ranking FY '.$fy,
                    'purpose' => 'Rank the approved projects of the agency Indicative PPMP for HoPE selection.',
                    'fiscalYear' => $fy,
                    'budgetCallId' => $ranking->budget_call_id,
                    'criteria' => [],
                    'tieBreak' => 'Two projects cannot share a rank (BRHMC answer B2d).',
                    'ceiling' => '0.00',
                    'entries' => $ranking->entries->map(function ($entry) use ($current): array {
                        $decision = $current->get($entry->project_proposal_id);

                        return [
                            'proposalId' => $entry->project_proposal_id,
                            'proposalNo' => (string) $entry->projectProposal?->business_number,
                            'title' => (string) $entry->projectProposal?->title,
                            'officeId' => $this->officeCode($entry->office_id),
                            'amount' => (string) $entry->total_amount,
                            'scores' => [],
                            'scoredByName' => $this->users[(int) $entry->recorded_by]['name'] ?? null,
                            'scoredAt' => $this->iso($entry->recorded_at),
                            'rank' => $entry->rank,
                            'decision' => $decision?->decision,
                            'decisionReason' => $decision?->reason,
                        ];
                    })->values()->all(),
                    'createdByName' => $this->users[(int) $ranking->created_by]['name'] ?? '',
                    'completedAt' => $this->iso($ranking->completed_at),
                    'completedByName' => $this->users[(int) $ranking->completed_by]['name'] ?? null,
                    'selection' => $allDecided && $lastDecision !== null ? [
                        'decidedAt' => $this->iso($lastDecision->decided_at),
                        'decidedById' => $this->users[(int) $lastDecision->decided_by]['email'] ?? '',
                        'decidedByName' => $this->users[(int) $lastDecision->decided_by]['name'] ?? '',
                        'deviates' => $current->contains(static fn (SelectionDecision $decision): bool => $decision->deviates_from_ranking),
                        'reason' => $lastDecision->reason,
                        'selectedCount' => $selected->count(),
                        'selectedAmount' => number_format((float) $ranking->entries->filter(static fn ($entry): bool => $selected->has($entry->project_proposal_id))->sum('total_amount'), 2, '.', ''),
                    ] : null,
                    'officeId' => null,
                    'recordVersion' => (int) $ranking->record_version,
                    'history' => $this->history('project_ranking', $ranking->id),
                    'createdAt' => $this->iso($ranking->created_at),
                    'updatedAt' => $this->iso($ranking->updated_at),
                ];
            })->all();
    }

    /** @return list<array<string, mixed>> */
    private function appVersions(): array
    {
        return AppVersion::query()->with(['items.projectProposal', 'workflowInstance.transitions', 'revision', 'supersededBy'])->orderBy('version_number')->get()
            ->map(function (AppVersion $app): array {
                $transitions = $app->workflowInstance->transitions->sortBy('occurred_at');
                $last = static fn (string $state) => $transitions->where('to_state', $state)->last();
                $approved = $last('approved');

                return [
                    'id' => $app->id,
                    'status' => $app->workflowInstance->current_state,
                    'number' => 'IAPP-'.$app->fiscal_year,
                    'businessNumber' => $app->business_number,
                    'title' => 'Indicative Annual Procurement Plan FY '.$app->fiscal_year,
                    'fiscalYear' => (int) $app->fiscal_year,
                    'budgetCallId' => $app->budget_call_id,
                    'version' => (int) $app->version_number,
                    'previousVersionId' => $app->supersedes_app_version_id,
                    'revisionReason' => $app->revision?->reason,
                    'supersededById' => $app->supersededBy?->id,
                    'sourceRoundIds' => array_values(array_filter([$app->project_ranking_id])),
                    'items' => $app->items->map(fn ($item): array => [
                        'id' => $item->id,
                        'itemNo' => (int) $item->line_number,
                        'proposalId' => $item->project_proposal_id,
                        'proposalNo' => (string) $item->projectProposal?->business_number,
                        'title' => $item->description,
                        'officeId' => $this->officeCode($item->office_id),
                        'category' => (string) $item->category,
                        'expenseClass' => $item->expense_class ?? 'MOOE',
                        'abc' => (string) ($item->abc ?? $item->amount),
                        'fyAmount' => (string) $item->amount,
                        'modeCode' => (string) ($item->mode_code ?? ''),
                        'modeLabel' => (string) ($item->mode_label ?? 'For BAC recommendation'),
                        'fundSource' => (string) $item->fund_source,
                        'schedule' => $item->schedule ?? PlanLineBuilder::scheduleFor((int) $app->fiscal_year, 'Q1'),
                        'requiresMyca' => (bool) $item->requires_myca,
                        'rank' => $item->project_rank,
                    ])->all(),
                    'totalAbc' => number_format((float) $app->items->sum(static fn ($item): float => (float) ($item->abc ?? $item->amount)), 2, '.', ''),
                    'totalAmount' => (string) $app->total_amount,
                    'contentHash' => $app->content_hash,
                    'createdByName' => $this->users[(int) $app->created_by]['name'] ?? '',
                    'generatedAt' => $this->iso($app->created_at),
                    'generatedByName' => $this->users[(int) $app->created_by]['name'] ?? '',
                    'reviewedAt' => $this->iso($last('reviewed')?->occurred_at),
                    'reviewedByName' => $this->users[(int) $last('reviewed')?->actor_id]['name'] ?? null,
                    'approvedAt' => $this->iso($approved?->occurred_at),
                    'approvedByName' => $this->users[(int) $approved?->actor_id]['name'] ?? null,
                    'lockedAt' => $this->iso($app->locked_at),
                    'lockedByName' => $this->users[(int) $app->locked_by]['name'] ?? null,
                    'workflowRecordVersion' => (int) $app->workflowInstance->record_version,
                    'officeId' => null,
                    'history' => $this->history('app_version', $app->id),
                    'createdAt' => $this->iso($app->created_at),
                    'updatedAt' => $this->iso($app->updated_at),
                ];
            })->all();
    }

    /** @return list<array<string, mixed>> */
    private function dbmPackages(): array
    {
        return PlanningDbmPackage::query()->with('appVersion')->orderBy('created_at')->get()
            ->map(function (PlanningDbmPackage $package): array {
                $details = $package->details ?? [];
                $fy = (int) $package->appVersion->fiscal_year;
                $components = $package->manifest['components'] ?? [];
                $recorded = $package->external_reference !== null;

                return [
                    'id' => $package->id,
                    'status' => $recorded ? 'submission_recorded' : 'ready',
                    'number' => 'DBM-'.$fy,
                    'title' => $details['title'] ?? 'DBM submission package FY '.$fy,
                    'fiscalYear' => $fy,
                    'purpose' => $details['purpose'] ?? 'Indicative PPMP, BP202 / WFP and Indicative APP for the budget proposal.',
                    'components' => [
                        'ppmpId' => $package->ppmp_version_id,
                        'ppmpLabel' => 'IPPMP-'.$fy.'-AGENCY · v'.($components['indicative_ppmp']['version_number'] ?? 1),
                        'bp202Id' => $package->bp202_wfp_package_id,
                        'bp202Label' => 'BP202-'.$fy,
                        'appId' => $package->app_version_id,
                        'appLabel' => 'IAPP-'.$fy.' · v'.($components['indicative_app']['version_number'] ?? 1),
                    ],
                    'manifestHash' => $package->manifest_hash,
                    'readyAt' => $this->iso($package->prepared_at),
                    'readyByName' => $this->users[(int) $package->prepared_by]['name'] ?? '',
                    'submission' => $recorded ? [
                        'externalRef' => $package->external_reference,
                        'submittedOn' => $package->external_submitted_on?->format('Y-m-d'),
                        'channel' => (string) ($details['channel'] ?? ''),
                        'receivedBy' => (string) ($details['receivedBy'] ?? ''),
                        'remarks' => (string) $package->external_remarks,
                        'recordedAt' => $this->iso($package->external_recorded_at),
                        'recordedByName' => $this->users[(int) $package->external_recorded_by]['name'] ?? '',
                    ] : null,
                    'createdByName' => $this->users[(int) $package->prepared_by]['name'] ?? '',
                    'documents' => [
                        ...$this->documents('planning_dbm_package', $package->id),
                        ...($package->evidence_artifact_id === null ? [] : [$this->documentRef(null, 'Submission acknowledgement', $package->evidence_artifact_id)]),
                    ],
                    'recordVersion' => (int) $package->record_version,
                    'officeId' => null,
                    'history' => $this->history('planning_dbm_package', $package->id),
                    'createdAt' => $this->iso($package->created_at),
                    'updatedAt' => $this->iso($package->updated_at),
                ];
            })->all();
    }

    /** @return list<array<string, mixed>> */
    private function documents(string $ownerType, string $ownerId): array
    {
        return PlanningAttachment::query()
            ->where('owner_type', $ownerType)
            ->where('owner_id', $ownerId)
            ->orderBy('created_at')
            ->get()
            ->map(fn (PlanningAttachment $attachment): array => $this->documentRef($attachment, $attachment->kind, $attachment->document_artifact_id))
            ->all();
    }

    /** @return array<string, mixed> */
    private function documentRef(?PlanningAttachment $attachment, string $kind, string $artifactId): array
    {
        $artifact = \App\Models\DocumentArtifact::query()->with('latestVersion')->find($artifactId);
        $version = $artifact?->latestVersion;
        $name = (string) ($version?->original_filename ?? $kind);
        $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        $status = $version?->status?->value;

        return [
            'id' => $attachment?->id ?? $artifactId,
            'name' => $name,
            'kind' => $kind,
            'fileType' => in_array($extension, ['pdf', 'docx', 'xlsx', 'jpg', 'png'], true) ? $extension : 'pdf',
            'sizeKb' => max(1, (int) round(((int) ($version?->size_bytes ?? 0)) / 1024)),
            'version' => (int) ($version?->version_number ?? 1),
            'status' => match ($status) {
                'pending_approval', 'pending_scan' => 'pending_review',
                'approved', 'superseded', 'quarantined', 'rejected' => $status,
                default => 'draft',
            },
            'uploadedAt' => $this->iso($version?->created_at) ?? '',
            'uploadedBy' => $this->users[(int) $version?->created_by]['name'] ?? '',
            'sha256' => $version?->file_hash,
            'reviewBy' => $attachment?->review_by,
            'reviewedBy' => $version?->approved_by === null ? null : ($this->users[(int) $version->approved_by]['name'] ?? null),
            'reviewedAt' => $this->iso($version?->approved_at),
        ];
    }

    /** @return list<array<string, mixed>> history entries, oldest first, from the audit trail */
    private function history(string $entityType, string $entityId): array
    {
        return AuditEvent::query()
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->orderBy('sequence')
            ->get()
            ->map(function (AuditEvent $event): array {
                $actor = $this->users[(int) $event->actor_id] ?? ['email' => '', 'name' => 'System'];
                $transition = $event->action === 'workflow.transition.executed';

                return [
                    'id' => (string) $event->id,
                    'at' => $this->iso($event->occurred_at ?? $event->created_at) ?? '',
                    'actorId' => $actor['email'],
                    'actorName' => $actor['name'],
                    'action' => $transition ? ucfirst(str_replace('_', ' ', (string) ($event->new_data['state'] ?? $event->new_data['transition'] ?? 'Status changed'))) : self::label($event->action),
                    'actionCode' => $transition ? ($event->new_data['transition'] ?? null) : $event->action,
                    'fromStatus' => $transition ? ($event->old_data['state'] ?? null) : null,
                    'toStatus' => $transition ? ($event->new_data['state'] ?? null) : null,
                    'reason' => $event->reason,
                ];
            })
            ->all();
    }

    private function creatorName(string $entityType, string $entityId): string
    {
        $event = AuditEvent::query()->where('entity_type', $entityType)->where('entity_id', $entityId)->orderBy('sequence')->first();

        return $event === null ? '' : ($this->users[(int) $event->actor_id]['name'] ?? '');
    }

    private function officeCode(int|string|null $officeId): ?string
    {
        return $officeId === null ? null : ($this->officeCodes[(int) $officeId] ?? null);
    }

    private function iso(DateTimeInterface|string|null $value): ?string
    {
        if (is_string($value)) {
            $value = \Illuminate\Support\Carbon::parse($value);
        }

        return $value?->format(DateTimeInterface::ATOM);
    }

    private static function label(string $action): string
    {
        return match ($action) {
            'planning.budget_call.created' => 'Created Budget Call',
            'planning.budget_call.updated' => 'Edited Budget Call details',
            'planning.budget_call.opened' => 'Open Budget Call',
            'planning.budget_call.closed' => 'Close Budget Call',
            'planning.budget_call.memorandum_attached', 'planning.document.attached' => 'Uploaded document',
            'planning.proposal.created' => 'Created proposal',
            'planning.proposal.updated' => 'Edited proposal',
            'planning.proposal.discussion_posted' => 'Posted in the discussion',
            'planning.proposal.snapshot.created' => 'Version kept for the record',
            'planning.ppmp.version.created' => 'Prepared Indicative PPMP',
            'planning.ppmp.consolidated' => 'Consolidated',
            'planning.ppmp.revision_created' => 'Created revision',
            'planning.bp202_wfp.generated' => 'Generated BP202 and WFP',
            'planning.ranking.created' => 'Created ranking round',
            'planning.ranking.entries_recorded' => 'Recorded ranks',
            'planning.ranking.completed' => 'Completed ranking',
            'planning.app.generated' => 'Generated Indicative APP',
            'planning.app.revision_created' => 'Created new version',
            'planning.app.locked' => 'Locked',
            'planning.dbm_package.prepared' => 'Prepared DBM submission package',
            'planning.dbm_package.external_submission_recorded' => 'Recorded DBM submission',
            default => ucfirst(str_replace(['planning.', '_', '.'], ['', ' ', ' '], $action)),
        };
    }
}

<?php

declare(strict_types=1);

namespace App\Application\Budget;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningAttachmentService;
use App\Application\Planning\PlanningContentHasher;
use App\Application\Planning\ProposalPlanData;
use App\Domain\Audit\AuditRecord;
use App\Models\FinalApp;
use App\Models\FinalAppItem;
use App\Models\FinalPpmp;
use App\Models\Office;
use App\Models\User;
use App\Models\WorkflowDefinition;
use App\Models\WorkflowInstance;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/**
 * FR-BUD-007/008. The Final Consolidated APP is consolidated by the BAC
 * Secretariat from every division's current approved Final PPMP, approved
 * by the HoPE and locked. A locked version is never edited: a later change
 * is a new version consolidated from the then-current Final PPMPs.
 * Supplemental APP rules are not built; they must come from BRHMC.
 */
final class FinalAppService
{
    public const WORKFLOW = 'budget.final_app';

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly ProposalPlanData $offices,
        private readonly PlanningContentHasher $hasher,
        private readonly PlanningAttachmentService $attachments,
    ) {}

    public function consolidate(int $fiscalYear, ?string $note, User $actor, ?string $requestId): FinalApp
    {
        $root = $this->offices->rootId();
        $this->authorization->authorize($actor, 'planning.app.generate', $root, 'budget');

        return DB::transaction(function () use ($fiscalYear, $note, $actor, $requestId, $root): FinalApp {
            // Version numbers are unique per fiscal year; a concurrent consolidation fails on that key.

            $inProgress = FinalApp::query()
                ->where('fiscal_year', $fiscalYear)
                ->whereHas('workflowInstance', static fn ($query) => $query->where('current_state', '!=', 'locked'))
                ->first();

            if ($inProgress !== null) {
                throw new BusinessValidationException('FINAL_APP_IN_PROGRESS', $inProgress->business_number.' is still in progress. Finish or return it before consolidating another version.', ['final_app' => ['Finish the version in progress.']]);
            }

            $sources = $this->currentSources($fiscalYear);

            if ($sources === []) {
                throw new BusinessValidationException('FINAL_APP_NO_SOURCES', 'No division has an approved Final PPMP yet.', ['final_ppmp' => ['Approve the divisions\' Final PPMPs first.']]);
            }

            $previous = self::currentLocked($fiscalYear);
            $sourceIds = array_map(static fn (FinalPpmp $ppmp): string => $ppmp->id, $sources);
            sort($sourceIds);

            if ($previous !== null) {
                $previousIds = $previous->source_final_ppmp_ids;
                sort($previousIds);

                if ($previousIds === $sourceIds) {
                    throw new BusinessValidationException('FINAL_APP_UNCHANGED', 'No approved Final PPMP has changed since '.$previous->business_number.'.', ['final_app' => ['Nothing new to consolidate.']]);
                }
            }

            $version = (int) FinalApp::query()->where('fiscal_year', $fiscalYear)->max('version_number') + 1;
            $definition = WorkflowDefinition::query()->where('code', self::WORKFLOW)->where('status', 'active')->orderByDesc('version')->firstOrFail();
            $id = Ulid::generate()->toString();

            $instance = WorkflowInstance::query()->create([
                'id' => Ulid::generate()->toString(),
                'workflow_definition_id' => $definition->id,
                'definition_version' => $definition->version,
                'entity_type' => 'final_app',
                'entity_id' => $id,
                'current_state' => $definition->schema()->initialState,
                'office_id' => $root,
                'record_version' => 1,
            ]);

            $app = FinalApp::query()->create([
                'id' => $id,
                'fiscal_year' => $fiscalYear,
                'version_number' => $version,
                'business_number' => sprintf('FAPP-%d-V%d', $fiscalYear, $version),
                'supersedes_id' => $previous?->id,
                'revision_note' => $note,
                'source_final_ppmp_ids' => $sourceIds,
                'workflow_instance_id' => $instance->id,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            $line = 0;

            foreach ($sources as $source) {
                foreach ($source->items as $item) {
                    FinalAppItem::query()->create([
                        'id' => Ulid::generate()->toString(),
                        'final_app_id' => $app->id,
                        'line_number' => ++$line,
                        'final_ppmp_id' => $source->id,
                        'final_ppmp_item_id' => $item->id,
                        'division_id' => $source->office_id,
                        'office_id' => $item->office_id,
                        'description' => $item->description,
                        'category' => $item->category,
                        'mode_label' => $item->mode_label,
                        'abc' => $item->amount,
                        'quarter' => $item->quarter,
                        'fund_id' => $item->fund_id,
                        'project_proposal_id' => $item->project_proposal_id,
                    ]);
                }
            }

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $actor->id,
                action: 'budget.final_app.consolidated',
                entityType: 'final_app',
                entityId: $app->id,
                officeId: $root,
                newData: ['business_number' => $app->business_number, 'sources' => $sourceIds, 'line_count' => $line, 'supersedes_id' => $previous?->id],
                reason: $note,
                requestId: $requestId,
            ));

            return $this->find($app->id);
        });
    }

    /** @return list<FinalPpmp> the current approved Final PPMP of every division */
    public function currentSources(int $fiscalYear): array
    {
        $divisions = FinalPpmp::query()->where('fiscal_year', $fiscalYear)->distinct()->orderBy('office_id')->pluck('office_id');
        $sources = [];

        foreach ($divisions as $divisionId) {
            $current = FinalPpmpService::currentApproved($fiscalYear, (int) $divisionId);

            if ($current !== null) {
                $sources[] = $current;
            }
        }

        return $sources;
    }

    /** True when every source of the APP is still its division's current approved Final PPMP. */
    public function sourcesCurrent(FinalApp $app): bool
    {
        $current = array_map(static fn (FinalPpmp $ppmp): string => $ppmp->id, $this->currentSources((int) $app->fiscal_year));

        return array_diff($app->source_final_ppmp_ids, $current) === [];
    }

    public static function currentLocked(int $fiscalYear): ?FinalApp
    {
        return FinalApp::query()
            ->where('fiscal_year', $fiscalYear)
            ->whereHas('workflowInstance', static fn ($query) => $query->where('current_state', 'locked'))
            ->orderByDesc('version_number')
            ->first();
    }

    public function contentHash(FinalApp $app): string
    {
        $items = FinalAppItem::query()->where('final_app_id', $app->id)->orderBy('line_number')->get()
            ->map(static fn (FinalAppItem $item): array => [
                'line_number' => $item->line_number,
                'final_ppmp_item_id' => $item->final_ppmp_item_id,
                'division_id' => $item->division_id,
                'office_id' => $item->office_id,
                'description' => $item->description,
                'abc' => (string) $item->abc,
                'quarter' => $item->quarter,
                'fund_id' => $item->fund_id,
                'mode_label' => $item->mode_label,
            ])->all();

        return $this->hasher->hash([
            'final_app_id' => $app->id,
            'business_number' => $app->business_number,
            'fiscal_year' => $app->fiscal_year,
            'version_number' => $app->version_number,
            'sources' => $app->source_final_ppmp_ids,
            'items' => $items,
        ]);
    }

    public function attachDocument(FinalApp $app, string $kind, UploadedFile $file, User $actor, ?string $requestId): void
    {
        $this->authorization->authorize($actor, 'planning.app.view', $this->offices->rootId(), 'budget');
        $this->attachments->attachToRecord('final_app', $app->id, $kind, null, $this->offices->rootId(), $file, $actor, $requestId);
    }

    public function find(string $id): FinalApp
    {
        return FinalApp::query()->with(['items', 'workflowInstance.definition', 'supersededBy'])->findOrFail($id);
    }
}

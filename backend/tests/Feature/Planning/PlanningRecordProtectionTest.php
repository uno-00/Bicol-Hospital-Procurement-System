<?php

declare(strict_types=1);

namespace Tests\Feature\Planning;

use App\Models\AppItem;
use App\Models\AppVersion;
use App\Models\RankingEntry;
use App\Models\SelectionDecision;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Planning\PlanningTestCase;

/**
 * The database itself refuses direct edits to Phase 1 decision records,
 * even when the application code is bypassed.
 */
final class PlanningRecordProtectionTest extends PlanningTestCase
{
    private function assertRefused(callable $statement, string $message): void
    {
        try {
            $statement();
            $this->fail('The database accepted a change it should refuse.');
        } catch (QueryException $exception) {
            $this->assertStringContainsString($message, $exception->getMessage());
        }
    }

    #[Test]
    public function selection_decisions_cannot_be_edited_or_deleted(): void
    {
        $context = $this->prepareSelectedProjects();
        $id = SelectionDecision::query()->where('project_ranking_id', $context['ranking_id'])->value('id');

        $this->assertRefused(
            fn () => DB::table('selection_decisions')->where('id', $id)->update(['decision' => 'not_selected']),
            'append-only',
        );

        $this->assertRefused(
            fn () => DB::table('selection_decisions')->where('id', $id)->delete(),
            'append-only',
        );
    }

    #[Test]
    public function completed_ranking_entries_cannot_be_edited(): void
    {
        $context = $this->prepareSelectedProjects();
        $id = RankingEntry::query()->where('project_ranking_id', $context['ranking_id'])->value('id');

        $this->assertRefused(
            fn () => DB::table('ranking_entries')->where('id', $id)->update(['rank' => 99]),
            'completed ranking',
        );

        $this->assertRefused(
            fn () => DB::table('project_rankings')->where('id', $context['ranking_id'])->update(['status' => 'draft']),
            'completed rankings',
        );
    }

    #[Test]
    public function locked_app_and_its_items_cannot_be_changed_or_deleted(): void
    {
        $context = $this->prepareLockedApp();
        $itemId = AppItem::query()->where('app_version_id', $context['app_id'])->value('id');

        $this->assertRefused(
            fn () => DB::table('app_versions')->where('id', $context['app_id'])->update(['total_amount' => '1.00']),
            'locked APP',
        );

        $this->assertRefused(
            fn () => DB::table('app_items')->where('id', $itemId)->update(['amount' => '1.00']),
            'append-only',
        );

        $this->assertRefused(
            fn () => DB::table('app_items')->where('id', $itemId)->delete(),
            'append-only',
        );

        $this->assertNotNull(AppVersion::query()->findOrFail($context['app_id'])->content_hash);
    }

    #[Test]
    public function recorded_dbm_submission_cannot_be_rewritten(): void
    {
        $context = $this->prepareLockedApp();

        $this->actingAs($this->bacSecretariat, 'internal');
        $package = $this->postJson('/api/v1/planning/indicative-app/'.$context['app_id'].'/dbm-package')->assertCreated();
        $packageId = $package->json('data.id');

        $this->postJson('/api/v1/planning/dbm-packages/'.$packageId.'/external-submission', [
            'external_reference' => 'DBM-REF-001',
            'submitted_on' => now()->format('Y-m-d'),
        ], ['If-Match' => '"1"'])->assertOk();

        $this->assertRefused(
            fn () => DB::table('planning_dbm_packages')->where('id', $packageId)->update(['external_reference' => 'EDITED']),
            'recorded DBM submission',
        );
    }
}

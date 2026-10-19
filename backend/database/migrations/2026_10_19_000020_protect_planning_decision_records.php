<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Database-level protection for Phase 1 decision records, on top of the
 * checks in the application code. These stop a direct UPDATE or DELETE,
 * for example from a database console, from rewriting history.
 *
 * - selection_decisions, app_items, app_revisions: append-only.
 * - project_rankings, ranking_entries: frozen once the round is completed.
 * - app_versions: never deleted; frozen once locked.
 * - planning_dbm_packages: never deleted; frozen once the external
 *   submission reference is recorded.
 *
 * Written for both MySQL (production) and SQLite (test suite), so the
 * tests exercise the same rules.
 */
return new class extends Migration
{
    /** @var list<array{name: string, table: string, event: string, condition: ?string, message: string}> */
    private array $rules = [
        ['name' => 'selection_decisions_no_update', 'table' => 'selection_decisions', 'event' => 'UPDATE', 'condition' => null, 'message' => 'selection_decisions is append-only'],
        ['name' => 'selection_decisions_no_delete', 'table' => 'selection_decisions', 'event' => 'DELETE', 'condition' => null, 'message' => 'selection_decisions is append-only'],
        ['name' => 'app_items_no_update', 'table' => 'app_items', 'event' => 'UPDATE', 'condition' => null, 'message' => 'app_items is append-only'],
        ['name' => 'app_items_no_delete', 'table' => 'app_items', 'event' => 'DELETE', 'condition' => null, 'message' => 'app_items is append-only'],
        ['name' => 'app_revisions_no_update', 'table' => 'app_revisions', 'event' => 'UPDATE', 'condition' => null, 'message' => 'app_revisions is append-only'],
        ['name' => 'app_revisions_no_delete', 'table' => 'app_revisions', 'event' => 'DELETE', 'condition' => null, 'message' => 'app_revisions is append-only'],
        ['name' => 'project_rankings_frozen_update', 'table' => 'project_rankings', 'event' => 'UPDATE', 'condition' => "OLD.status = 'completed'", 'message' => 'completed rankings cannot be changed'],
        ['name' => 'project_rankings_no_delete', 'table' => 'project_rankings', 'event' => 'DELETE', 'condition' => null, 'message' => 'rankings cannot be deleted'],
        ['name' => 'ranking_entries_frozen_update', 'table' => 'ranking_entries', 'event' => 'UPDATE', 'condition' => "(SELECT status FROM project_rankings WHERE id = OLD.project_ranking_id) = 'completed'", 'message' => 'entries of a completed ranking cannot be changed'],
        ['name' => 'ranking_entries_no_delete', 'table' => 'ranking_entries', 'event' => 'DELETE', 'condition' => null, 'message' => 'ranking entries cannot be deleted'],
        ['name' => 'app_versions_frozen_update', 'table' => 'app_versions', 'event' => 'UPDATE', 'condition' => 'OLD.locked_at IS NOT NULL', 'message' => 'locked APP versions cannot be changed'],
        ['name' => 'app_versions_no_delete', 'table' => 'app_versions', 'event' => 'DELETE', 'condition' => null, 'message' => 'APP versions cannot be deleted'],
        ['name' => 'dbm_packages_frozen_update', 'table' => 'planning_dbm_packages', 'event' => 'UPDATE', 'condition' => "OLD.status <> 'prepared'", 'message' => 'a recorded DBM submission cannot be changed'],
        ['name' => 'dbm_packages_no_delete', 'table' => 'planning_dbm_packages', 'event' => 'DELETE', 'condition' => null, 'message' => 'DBM packages cannot be deleted'],
    ];

    public function up(): void
    {
        $driver = Schema::getConnection()->getDriverName();

        foreach ($this->rules as $rule) {
            match ($driver) {
                'mysql' => DB::unprepared($this->mysqlTrigger($rule)),
                'sqlite' => DB::unprepared($this->sqliteTrigger($rule)),
                default => null,
            };
        }
    }

    public function down(): void
    {
        foreach ($this->rules as $rule) {
            DB::unprepared('DROP TRIGGER IF EXISTS '.$rule['name']);
        }
    }

    /** @param  array{name: string, table: string, event: string, condition: ?string, message: string}  $rule */
    private function mysqlTrigger(array $rule): string
    {
        $signal = "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '{$rule['message']}'";
        $body = $rule['condition'] === null
            ? $signal
            : "BEGIN IF {$rule['condition']} THEN {$signal}; END IF; END";

        return "CREATE TRIGGER {$rule['name']} BEFORE {$rule['event']} ON {$rule['table']} FOR EACH ROW {$body}";
    }

    /** @param  array{name: string, table: string, event: string, condition: ?string, message: string}  $rule */
    private function sqliteTrigger(array $rule): string
    {
        $when = $rule['condition'] === null ? '' : " WHEN {$rule['condition']}";

        return "CREATE TRIGGER {$rule['name']} BEFORE {$rule['event']} ON {$rule['table']} FOR EACH ROW{$when} BEGIN SELECT RAISE(ABORT, '{$rule['message']}'); END";
    }
};

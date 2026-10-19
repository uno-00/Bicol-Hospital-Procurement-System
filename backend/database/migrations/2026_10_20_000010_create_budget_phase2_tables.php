<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 2: funds (GAA / income), division allocations, the fund ledger
 * that prevents over-allocation, Final PPMPs and the Final Consolidated APP.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('funds', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->unsignedSmallInteger('fiscal_year');
            $table->string('business_number', 32)->unique();
            $table->string('title');
            $table->string('source');
            $table->string('classification');
            $table->string('class_code', 8);
            $table->string('legal_basis')->default('');
            $table->string('allotment_ref')->default('');
            $table->decimal('amount', 18, 2);
            $table->boolean('awaiting_enactment')->default(false);
            $table->date('available_until')->nullable();
            $table->text('description')->nullable();
            $table->string('status', 16)->default('draft');
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('recorded_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->index(['fiscal_year', 'status']);
        });

        Schema::create('fund_allocations', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->unsignedSmallInteger('fiscal_year');
            $table->foreignId('office_id')->constrained();
            $table->string('business_number', 40)->unique();
            $table->string('title');
            $table->string('kind', 16)->default('annual');
            $table->text('purpose')->nullable();
            $table->decimal('requested_amount', 18, 2)->default(0);
            $table->char('workflow_instance_id', 26)->unique();
            $table->json('confirmed_lines')->nullable();
            $table->decimal('confirmed_amount', 18, 2)->nullable();
            $table->foreignId('confirmed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('confirmed_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances');
            $table->index(['fiscal_year', 'office_id']);
        });

        Schema::create('fund_allocation_lines', function (Blueprint $table): void {
            $table->id();
            $table->char('fund_allocation_id', 26);
            $table->char('fund_id', 26);
            $table->decimal('amount', 18, 2);
            $table->timestamps();

            $table->foreign('fund_allocation_id')->references('id')->on('fund_allocations')->cascadeOnDelete();
            $table->foreign('fund_id')->references('id')->on('funds');
            $table->unique(['fund_allocation_id', 'fund_id'], 'alloc_line_fund_uniq');
        });

        Schema::create('fund_ledger_entries', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('entry_number', 32)->unique();
            $table->unsignedSmallInteger('fiscal_year');
            $table->char('fund_id', 26);
            $table->foreignId('office_id')->constrained();
            $table->char('fund_allocation_id', 26)->nullable();
            $table->string('entry_type', 24);
            $table->decimal('amount', 18, 2);
            $table->decimal('fund_unallocated_before', 18, 2);
            $table->string('description');
            $table->foreignId('posted_by')->constrained('users');
            $table->timestamp('posted_at');
            $table->timestamps();

            $table->foreign('fund_id')->references('id')->on('funds');
            $table->foreign('fund_allocation_id')->references('id')->on('fund_allocations');
            $table->index(['fund_id', 'entry_type']);
            $table->index(['fiscal_year', 'office_id']);
        });

        Schema::create('final_ppmps', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->unsignedSmallInteger('fiscal_year');
            $table->foreignId('office_id')->constrained();
            $table->string('business_number', 40);
            $table->unsignedInteger('version_number');
            $table->char('supersedes_id', 26)->nullable()->unique();
            $table->string('revision_note', 2000)->nullable();
            $table->char('workflow_instance_id', 26)->unique();
            $table->char('source_app_version_id', 26)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances');
            $table->foreign('supersedes_id')->references('id')->on('final_ppmps');
            $table->unique(['fiscal_year', 'office_id', 'version_number'], 'final_ppmp_version_uniq');
        });

        Schema::create('final_ppmp_items', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('final_ppmp_id', 26);
            $table->unsignedInteger('line_number');
            $table->foreignId('office_id')->constrained();
            $table->string('description');
            $table->string('category', 128)->default('');
            $table->string('unit', 32)->default('lot');
            $table->decimal('quantity', 14, 2)->default(1);
            $table->decimal('unit_cost', 18, 2);
            $table->decimal('amount', 18, 2);
            $table->string('expense_class', 8)->default('MOOE');
            $table->char('fund_id', 26)->nullable();
            $table->string('quarter', 4)->default('Q1');
            $table->string('mode_label', 128)->nullable();
            $table->char('project_proposal_id', 26)->nullable();
            $table->char('app_item_id', 26)->nullable();
            $table->timestamps();

            $table->foreign('final_ppmp_id')->references('id')->on('final_ppmps')->cascadeOnDelete();
            $table->foreign('fund_id')->references('id')->on('funds');
            $table->foreign('project_proposal_id')->references('id')->on('project_proposals');
            $table->index(['final_ppmp_id', 'line_number']);
        });

        Schema::create('final_apps', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->unsignedSmallInteger('fiscal_year');
            $table->unsignedInteger('version_number');
            $table->string('business_number', 40)->unique();
            $table->char('supersedes_id', 26)->nullable()->unique();
            $table->string('revision_note', 2000)->nullable();
            $table->json('source_final_ppmp_ids');
            $table->char('workflow_instance_id', 26)->unique();
            $table->char('content_hash', 64)->nullable();
            $table->foreignId('locked_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('locked_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances');
            $table->foreign('supersedes_id')->references('id')->on('final_apps');
            $table->unique(['fiscal_year', 'version_number'], 'final_app_version_uniq');
        });

        Schema::create('final_app_items', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('final_app_id', 26);
            $table->unsignedInteger('line_number');
            $table->char('final_ppmp_id', 26);
            $table->char('final_ppmp_item_id', 26);
            $table->foreignId('division_id')->constrained('offices');
            $table->foreignId('office_id')->constrained();
            $table->string('description');
            $table->string('category', 128)->default('');
            $table->string('mode_label', 128)->nullable();
            $table->decimal('abc', 18, 2);
            $table->string('quarter', 4);
            $table->char('fund_id', 26)->nullable();
            $table->char('project_proposal_id', 26)->nullable();
            $table->timestamps();

            $table->foreign('final_app_id')->references('id')->on('final_apps');
            $table->foreign('final_ppmp_id')->references('id')->on('final_ppmps');
            $table->foreign('final_ppmp_item_id')->references('id')->on('final_ppmp_items');
            $table->unique(['final_app_id', 'line_number'], 'final_app_item_line_uniq');
        });

        $this->protect();
    }

    public function down(): void
    {
        foreach (self::RULES as $rule) {
            DB::unprepared('DROP TRIGGER IF EXISTS '.$rule[0]);
        }

        Schema::dropIfExists('final_app_items');
        Schema::dropIfExists('final_apps');
        Schema::dropIfExists('final_ppmp_items');
        Schema::dropIfExists('final_ppmps');
        Schema::dropIfExists('fund_ledger_entries');
        Schema::dropIfExists('fund_allocation_lines');
        Schema::dropIfExists('fund_allocations');
        Schema::dropIfExists('funds');
    }

    /** name, table, event, condition, message */
    private const RULES = [
        ['fund_ledger_no_update', 'fund_ledger_entries', 'UPDATE', null, 'fund_ledger_entries is append-only'],
        ['fund_ledger_no_delete', 'fund_ledger_entries', 'DELETE', null, 'fund_ledger_entries is append-only'],
        ['final_app_items_no_update', 'final_app_items', 'UPDATE', null, 'final_app_items is append-only'],
        ['final_app_items_no_delete', 'final_app_items', 'DELETE', null, 'final_app_items is append-only'],
        ['final_apps_frozen_update', 'final_apps', 'UPDATE', 'OLD.locked_at IS NOT NULL', 'locked Final APP versions cannot be changed'],
        ['final_apps_no_delete', 'final_apps', 'DELETE', null, 'Final APP versions cannot be deleted'],
    ];

    private function protect(): void
    {
        $driver = Schema::getConnection()->getDriverName();

        foreach (self::RULES as [$name, $table, $event, $condition, $message]) {
            if ($driver === 'mysql') {
                $signal = "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '{$message}'";
                $body = $condition === null ? $signal : "BEGIN IF {$condition} THEN {$signal}; END IF; END";
                DB::unprepared("CREATE TRIGGER {$name} BEFORE {$event} ON {$table} FOR EACH ROW {$body}");
            } elseif ($driver === 'sqlite') {
                $when = $condition === null ? '' : " WHEN {$condition}";
                DB::unprepared("CREATE TRIGGER {$name} BEFORE {$event} ON {$table} FOR EACH ROW{$when} BEGIN SELECT RAISE(ABORT, '{$message}'); END");
            }
        }
    }
};

<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_rankings', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('budget_call_id', 26)->unique();
            $table->char('source_ppmp_version_id', 26);
            $table->foreignId('legal_policy_version_id')->constrained('legal_policy_versions');
            $table->string('status', 16)->default('draft');
            $table->json('final_order')->nullable();
            $table->char('final_order_hash', 64)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('completed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('completed_at')->nullable();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->foreign('budget_call_id')->references('id')->on('budget_calls');
            $table->foreign('source_ppmp_version_id')->references('id')->on('indicative_ppmp_versions');
        });

        Schema::create('ranking_entries', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('project_ranking_id', 26);
            $table->char('project_proposal_id', 26);
            $table->foreignId('office_id')->constrained();
            $table->decimal('total_amount', 18, 2);
            $table->unsignedInteger('rank')->nullable();
            $table->decimal('score', 9, 4)->nullable();
            $table->string('remarks', 2000)->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('recorded_at')->nullable();
            $table->timestamps();

            $table->foreign('project_ranking_id')->references('id')->on('project_rankings');
            $table->foreign('project_proposal_id')->references('id')->on('project_proposals');
            $table->unique(['project_ranking_id', 'project_proposal_id'], 'ranking_entry_proposal_uniq');
        });

        Schema::create('selection_decisions', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('budget_call_id', 26);
            $table->char('project_ranking_id', 26);
            $table->char('project_proposal_id', 26);
            $table->unsignedInteger('rank_at_decision')->nullable();
            $table->string('decision', 16);
            $table->string('reason', 2000)->nullable();
            $table->boolean('deviates_from_ranking')->default(false);
            $table->char('supersedes_id', 26)->nullable()->unique();
            $table->foreignId('decided_by')->constrained('users');
            $table->timestamp('decided_at');
            $table->timestamps();

            $table->foreign('budget_call_id')->references('id')->on('budget_calls');
            $table->foreign('project_ranking_id')->references('id')->on('project_rankings');
            $table->foreign('project_proposal_id')->references('id')->on('project_proposals');
            $table->foreign('supersedes_id')->references('id')->on('selection_decisions');
            $table->index(['project_ranking_id', 'project_proposal_id'], 'selection_ranking_proposal_idx');
        });

        Schema::create('app_versions', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('budget_call_id', 26);
            $table->unsignedSmallInteger('fiscal_year');
            $table->string('app_type', 16);
            $table->unsignedInteger('version_number');
            $table->string('business_number', 64)->unique();
            $table->char('workflow_instance_id', 26)->unique();
            $table->char('project_ranking_id', 26)->nullable();
            $table->char('source_ppmp_version_id', 26)->nullable();
            $table->char('supersedes_app_version_id', 26)->nullable()->unique();
            $table->foreignId('office_id')->constrained();
            $table->decimal('total_amount', 18, 2)->default(0);
            $table->char('currency', 3)->default('PHP');
            $table->char('content_hash', 64)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('locked_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('locked_at')->nullable();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->foreign('budget_call_id')->references('id')->on('budget_calls');
            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances');
            $table->foreign('project_ranking_id')->references('id')->on('project_rankings');
            $table->foreign('source_ppmp_version_id')->references('id')->on('indicative_ppmp_versions');
            $table->foreign('supersedes_app_version_id')->references('id')->on('app_versions');
            $table->unique(['budget_call_id', 'app_type', 'version_number'], 'app_version_number_uniq');
        });

        Schema::create('app_items', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('app_version_id', 26);
            $table->unsignedInteger('line_number');
            $table->char('indicative_ppmp_item_id', 26)->nullable();
            $table->char('project_proposal_id', 26);
            $table->char('selection_decision_id', 26)->nullable();
            $table->unsignedInteger('project_rank')->nullable();
            $table->foreignId('office_id')->constrained();
            $table->string('description');
            $table->decimal('amount', 18, 2);
            $table->char('currency', 3)->default('PHP');
            $table->string('inclusion_status', 16)->default('included');
            $table->timestamps();

            $table->foreign('app_version_id')->references('id')->on('app_versions');
            $table->foreign('indicative_ppmp_item_id')->references('id')->on('indicative_ppmp_items');
            $table->foreign('project_proposal_id')->references('id')->on('project_proposals');
            $table->foreign('selection_decision_id')->references('id')->on('selection_decisions');
            $table->unique(['app_version_id', 'line_number'], 'app_item_line_uniq');
        });

        Schema::create('app_revisions', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('app_version_id', 26)->unique();
            $table->char('supersedes_app_version_id', 26);
            $table->string('reason', 2000);
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();

            $table->foreign('app_version_id')->references('id')->on('app_versions');
            $table->foreign('supersedes_app_version_id')->references('id')->on('app_versions');
        });

        Schema::create('planning_dbm_packages', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('budget_call_id', 26);
            $table->char('app_version_id', 26)->unique();
            $table->char('ppmp_version_id', 26);
            $table->char('bp202_wfp_package_id', 26);
            $table->string('status', 32)->default('prepared');
            $table->json('manifest');
            $table->char('manifest_hash', 64);
            $table->foreignId('prepared_by')->constrained('users');
            $table->timestamp('prepared_at');
            $table->string('external_reference', 128)->nullable();
            $table->date('external_submitted_on')->nullable();
            $table->string('external_remarks', 2000)->nullable();
            $table->foreignId('external_recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('external_recorded_at')->nullable();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->foreign('budget_call_id')->references('id')->on('budget_calls');
            $table->foreign('app_version_id')->references('id')->on('app_versions');
            $table->foreign('ppmp_version_id')->references('id')->on('indicative_ppmp_versions');
            $table->foreign('bp202_wfp_package_id')->references('id')->on('planning_bp202_wfp_packages');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('planning_dbm_packages');
        Schema::dropIfExists('app_revisions');
        Schema::dropIfExists('app_items');
        Schema::dropIfExists('app_versions');
        Schema::dropIfExists('selection_decisions');
        Schema::dropIfExists('ranking_entries');
        Schema::dropIfExists('project_rankings');
    }
};

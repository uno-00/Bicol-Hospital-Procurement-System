<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Fields the Phase 1 screens show that the backend did not store yet:
 * Budget Call dates and lists, proposal form content, line item units and
 * expense classes, PPMP line details, BP202 versions, APP line details and
 * DBM package details. Also proposal discussion posts and general record
 * attachments. Runs before the protection triggers so SQLite keeps them.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('budget_calls', function (Blueprint $table): void {
            $table->string('business_number', 32)->nullable()->unique();
            $table->date('opens_on')->nullable();
            $table->date('closes_on')->nullable();
            $table->json('details')->nullable();
        });

        Schema::table('project_proposals', function (Blueprint $table): void {
            $table->json('details')->nullable();
        });

        Schema::table('project_proposal_items', function (Blueprint $table): void {
            $table->string('unit', 32)->nullable();
            $table->decimal('quantity', 14, 2)->nullable();
            $table->decimal('unit_cost', 18, 2)->nullable();
            $table->string('expense_class', 8)->nullable();
        });

        Schema::create('proposal_discussion_posts', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('project_proposal_id', 26);
            $table->char('parent_id', 26)->nullable();
            $table->foreignId('author_id')->constrained('users');
            $table->string('author_role', 64)->nullable();
            $table->text('body');
            $table->timestamps();

            $table->foreign('project_proposal_id')->references('id')->on('project_proposals');
            $table->index(['project_proposal_id', 'created_at']);
        });

        Schema::create('planning_attachments', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('owner_type', 64);
            $table->char('owner_id', 26);
            $table->string('kind', 64);
            $table->string('review_by', 64)->nullable();
            $table->char('document_artifact_id', 26);
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();

            $table->foreign('document_artifact_id')->references('id')->on('document_artifacts');
            $table->index(['owner_type', 'owner_id']);
        });

        Schema::table('indicative_ppmp_versions', function (Blueprint $table): void {
            $table->timestamp('consolidated_at')->nullable();
            $table->unsignedBigInteger('consolidated_by')->nullable();
        });

        // A project with both CO and MOOE items gives one line per class.
        Schema::table('indicative_ppmp_items', function (Blueprint $table): void {
            $table->index('indicative_ppmp_version_id', 'indic_ppmp_item_version_idx');
            $table->index('project_proposal_id', 'indic_ppmp_item_proposal_idx');
        });

        Schema::table('indicative_ppmp_items', function (Blueprint $table): void {
            $table->dropUnique('indic_ppmp_item_src_uniq');
        });

        Schema::table('indicative_ppmp_items', function (Blueprint $table): void {
            $table->unsignedBigInteger('office_id')->nullable();
            $table->string('category', 128)->nullable();
            $table->string('expense_class', 8)->nullable();
            $table->decimal('quantity', 14, 2)->nullable();
            $table->string('unit', 32)->nullable();
            $table->string('schedule', 4)->nullable();
            $table->boolean('requires_myca')->default(false);
            $table->string('fund_source', 128)->nullable();
        });

        Schema::table('planning_bp202_wfp_packages', function (Blueprint $table): void {
            $table->unsignedInteger('version_number')->default(1);
            $table->char('supersedes_package_id', 26)->nullable();
        });

        Schema::table('planning_bp202_wfp_packages', function (Blueprint $table): void {
            $table->index('budget_call_id', 'bp202_pkg_call_idx');
        });

        Schema::table('planning_bp202_wfp_packages', function (Blueprint $table): void {
            $table->dropUnique(['budget_call_id']);
            $table->unique(['budget_call_id', 'version_number'], 'bp202_pkg_version_uniq');
        });

        Schema::table('app_items', function (Blueprint $table): void {
            $table->string('category', 128)->nullable();
            $table->string('expense_class', 8)->nullable();
            $table->decimal('abc', 18, 2)->nullable();
            $table->string('fund_source', 128)->nullable();
            $table->json('schedule')->nullable();
            $table->boolean('requires_myca')->default(false);
            $table->string('mode_code', 64)->nullable();
            $table->string('mode_label', 128)->nullable();
        });

        Schema::table('planning_dbm_packages', function (Blueprint $table): void {
            $table->json('details')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('planning_dbm_packages', fn (Blueprint $table) => $table->dropColumn('details'));
        Schema::table('app_items', fn (Blueprint $table) => $table->dropColumn(['category', 'expense_class', 'abc', 'fund_source', 'schedule', 'requires_myca', 'mode_code', 'mode_label']));
        Schema::table('planning_bp202_wfp_packages', function (Blueprint $table): void {
            $table->dropUnique('bp202_pkg_version_uniq');
            $table->unique('budget_call_id');
        });
        Schema::table('planning_bp202_wfp_packages', fn (Blueprint $table) => $table->dropColumn(['version_number', 'supersedes_package_id']));
        Schema::table('indicative_ppmp_items', fn (Blueprint $table) => $table->dropColumn(['office_id', 'category', 'expense_class', 'quantity', 'unit', 'schedule', 'requires_myca', 'fund_source']));
        Schema::table('indicative_ppmp_versions', fn (Blueprint $table) => $table->dropColumn(['consolidated_at', 'consolidated_by']));
        Schema::dropIfExists('planning_attachments');
        Schema::dropIfExists('proposal_discussion_posts');
        Schema::table('project_proposal_items', fn (Blueprint $table) => $table->dropColumn(['unit', 'quantity', 'unit_cost', 'expense_class']));
        Schema::table('project_proposals', fn (Blueprint $table) => $table->dropColumn('details'));
        Schema::table('budget_calls', function (Blueprint $table): void {
            $table->dropUnique(['business_number']);
            $table->dropColumn(['business_number', 'opens_on', 'closes_on', 'details']);
        });
    }
};

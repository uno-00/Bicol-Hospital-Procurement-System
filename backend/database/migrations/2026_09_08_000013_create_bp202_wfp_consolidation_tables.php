<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('planning_bp202_wfp_packages', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('budget_call_id', 26)->unique();
            $table->char('source_ppmp_version_id', 26);
            $table->string('status', 16)->default('generated');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->foreign('budget_call_id')->references('id')->on('budget_calls');
            $table->foreign('source_ppmp_version_id')->references('id')->on('indicative_ppmp_versions');
        });

        Schema::create('planning_bp202_wfp_lines', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('planning_bp202_wfp_package_id', 26);
            $table->string('line_type', 8);
            $table->unsignedInteger('line_number');
            $table->char('indicative_ppmp_item_id', 26)->nullable();
            $table->char('project_proposal_id', 26);
            $table->unsignedSmallInteger('fiscal_year')->nullable();
            $table->string('description');
            $table->decimal('amount', 18, 2);
            $table->char('currency', 3)->default('PHP');
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->foreign('planning_bp202_wfp_package_id', 'bp202_wfp_lines_pkg_fk')
                ->references('id')
                ->on('planning_bp202_wfp_packages')
                ->cascadeOnDelete();
            $table->foreign('indicative_ppmp_item_id')->references('id')->on('indicative_ppmp_items')->nullOnDelete();
            $table->foreign('project_proposal_id')->references('id')->on('project_proposals');
            $table->unique(['planning_bp202_wfp_package_id', 'line_type', 'line_number'], 'bp202_wfp_line_num_uniq');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('planning_bp202_wfp_lines');
        Schema::dropIfExists('planning_bp202_wfp_packages');
    }
};

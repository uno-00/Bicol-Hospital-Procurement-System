<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('budget_calls', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->unsignedSmallInteger('fiscal_year');
            $table->string('title');
            $table->text('instructions')->nullable();
            $table->timestamp('opens_at')->nullable();
            $table->timestamp('closes_at')->nullable();
            $table->string('status', 16)->default('draft');
            $table->foreignId('opened_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('closed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->index(['fiscal_year', 'status']);
        });

        Schema::create('project_proposals', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('budget_call_id', 26);
            $table->char('workflow_instance_id', 26)->unique();
            $table->foreignId('office_id')->constrained();
            $table->string('business_number', 64);
            $table->string('structure_type', 16)->default('single');
            $table->string('title');
            $table->text('objective')->nullable();
            $table->decimal('total_estimated_amount', 18, 2);
            $table->char('currency', 3)->default('PHP');
            $table->boolean('requires_myca')->default(false);
            $table->unsignedSmallInteger('target_implementation_year')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->foreign('budget_call_id')->references('id')->on('budget_calls');
            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances');
            $table->unique('business_number');
            $table->index(['budget_call_id', 'office_id']);
        });

        Schema::create('project_proposal_items', function (Blueprint $table): void {
            $table->id();
            $table->char('project_proposal_id', 26);
            $table->unsignedInteger('line_number');
            $table->string('title');
            $table->text('description')->nullable();
            $table->decimal('estimated_amount', 18, 2);
            $table->timestamps();

            $table->foreign('project_proposal_id')->references('id')->on('project_proposals')->cascadeOnDelete();
            $table->unique(['project_proposal_id', 'line_number'], 'proposal_items_prop_line_uniq');
        });

        Schema::create('project_proposal_year_amounts', function (Blueprint $table): void {
            $table->id();
            $table->char('project_proposal_id', 26);
            $table->unsignedSmallInteger('fiscal_year');
            $table->decimal('amount', 18, 2);
            $table->timestamps();

            $table->foreign('project_proposal_id')->references('id')->on('project_proposals')->cascadeOnDelete();
            $table->unique(['project_proposal_id', 'fiscal_year'], 'proposal_year_amt_uniq');
        });

        Schema::create('proposal_planning_sections', function (Blueprint $table): void {
            $table->id();
            $table->char('project_proposal_id', 26);
            $table->string('section_type', 32);
            $table->json('content')->nullable();
            $table->string('status', 16)->default('draft');
            $table->timestamps();

            $table->foreign('project_proposal_id')->references('id')->on('project_proposals')->cascadeOnDelete();
            $table->unique(['project_proposal_id', 'section_type'], 'proposal_sections_type_uniq');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('proposal_planning_sections');
        Schema::dropIfExists('project_proposal_year_amounts');
        Schema::dropIfExists('project_proposal_items');
        Schema::dropIfExists('project_proposals');
        Schema::dropIfExists('budget_calls');
    }
};

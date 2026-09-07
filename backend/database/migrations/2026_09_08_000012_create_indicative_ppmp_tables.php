<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('indicative_ppmp_versions', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('budget_call_id', 26);
            $table->foreignId('office_id')->constrained();
            $table->string('scope', 16);
            $table->unsignedInteger('version_number')->default(1);
            $table->string('status', 16)->default('draft');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->foreign('budget_call_id')->references('id')->on('budget_calls');
            $table->unique(['budget_call_id', 'office_id', 'scope'], 'indic_ppmp_scope_uniq');
            $table->index(['budget_call_id', 'scope', 'status']);
        });

        Schema::create('indicative_ppmp_items', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('indicative_ppmp_version_id', 26);
            $table->char('project_proposal_id', 26);
            $table->unsignedBigInteger('project_proposal_item_id')->nullable();
            $table->unsignedInteger('line_number');
            $table->string('description');
            $table->decimal('amount', 18, 2);
            $table->char('currency', 3)->default('PHP');
            $table->timestamps();

            $table->foreign('indicative_ppmp_version_id')->references('id')->on('indicative_ppmp_versions')->cascadeOnDelete();
            $table->foreign('project_proposal_id')->references('id')->on('project_proposals');
            $table->foreign('project_proposal_item_id')->references('id')->on('project_proposal_items')->nullOnDelete();
            $table->unique(
                ['indicative_ppmp_version_id', 'project_proposal_id', 'project_proposal_item_id'],
                'indic_ppmp_item_src_uniq',
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('indicative_ppmp_items');
        Schema::dropIfExists('indicative_ppmp_versions');
    }
};

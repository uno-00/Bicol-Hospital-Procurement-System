<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('proposal_planning_sections', function (Blueprint $table): void {
            $table->char('document_artifact_id', 26)->nullable()->after('content');
            $table->unsignedBigInteger('record_version')->default(1)->after('status');

            $table->foreign('document_artifact_id')
                ->references('id')
                ->on('document_artifacts')
                ->nullOnDelete();
        });

        Schema::create('project_proposal_snapshots', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('project_proposal_id', 26);
            $table->unsignedInteger('snapshot_number');
            $table->string('reason', 32);
            $table->unsignedBigInteger('workflow_transition_id')->nullable();
            $table->json('payload');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->foreign('project_proposal_id')->references('id')->on('project_proposals')->cascadeOnDelete();
            $table->foreign('workflow_transition_id')->references('id')->on('workflow_transitions')->nullOnDelete();
            $table->unique(['project_proposal_id', 'snapshot_number'], 'proposal_snapshots_num_uniq');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_proposal_snapshots');

        Schema::table('proposal_planning_sections', function (Blueprint $table): void {
            $table->dropForeign(['document_artifact_id']);
            $table->dropColumn(['document_artifact_id', 'record_version']);
        });
    }
};

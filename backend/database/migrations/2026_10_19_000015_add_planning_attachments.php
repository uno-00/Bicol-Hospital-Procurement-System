<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * BRHMC answer C4: a Budget Call must carry a memorandum or policy.
 * BRHMC answer B4: a DBM submission is recorded only with evidence attached.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('budget_calls', function (Blueprint $table): void {
            $table->char('memorandum_artifact_id', 26)->nullable();
            $table->foreign('memorandum_artifact_id', 'budget_calls_memo_fk')->references('id')->on('document_artifacts');
        });

        Schema::table('planning_dbm_packages', function (Blueprint $table): void {
            $table->char('evidence_artifact_id', 26)->nullable();
            $table->foreign('evidence_artifact_id', 'dbm_packages_evidence_fk')->references('id')->on('document_artifacts');
        });
    }

    public function down(): void
    {
        Schema::table('planning_dbm_packages', function (Blueprint $table): void {
            $table->dropForeign('dbm_packages_evidence_fk');
            $table->dropColumn('evidence_artifact_id');
        });

        Schema::table('budget_calls', function (Blueprint $table): void {
            $table->dropForeign('budget_calls_memo_fk');
            $table->dropColumn('memorandum_artifact_id');
        });
    }
};

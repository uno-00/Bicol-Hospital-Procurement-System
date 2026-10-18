<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Controlled Indicative PPMP revisions. A revision is a new version that
 * points at the version it replaces, with a reason. Older versions are
 * kept unchanged, so the one-per-scope unique key now includes the version.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('indicative_ppmp_versions', function (Blueprint $table): void {
            $table->char('supersedes_ppmp_version_id', 26)->nullable()->unique('indic_ppmp_supersedes_uniq');
            $table->string('revision_reason', 2000)->nullable();

            $table->foreign('supersedes_ppmp_version_id', 'indic_ppmp_supersedes_fk')
                ->references('id')
                ->on('indicative_ppmp_versions');
        });

        Schema::table('indicative_ppmp_versions', function (Blueprint $table): void {
            $table->unique(['budget_call_id', 'office_id', 'scope', 'version_number'], 'indic_ppmp_scope_version_uniq');
        });

        Schema::table('indicative_ppmp_versions', function (Blueprint $table): void {
            $table->dropUnique('indic_ppmp_scope_uniq');
        });
    }

    public function down(): void
    {
        Schema::table('indicative_ppmp_versions', function (Blueprint $table): void {
            $table->unique(['budget_call_id', 'office_id', 'scope'], 'indic_ppmp_scope_uniq');
        });

        Schema::table('indicative_ppmp_versions', function (Blueprint $table): void {
            $table->dropUnique('indic_ppmp_scope_version_uniq');
            $table->dropForeign('indic_ppmp_supersedes_fk');
            $table->dropUnique('indic_ppmp_supersedes_uniq');
            $table->dropColumn(['supersedes_ppmp_version_id', 'revision_reason']);
        });
    }
};

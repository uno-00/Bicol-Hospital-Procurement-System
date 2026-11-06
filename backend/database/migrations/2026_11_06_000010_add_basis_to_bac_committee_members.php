<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The Office Order (and reason) under which a person joined the committee.
 * Before this, only an ended membership carried a reason, so a change that
 * only added members kept no record of its Office Order.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bac_committee_members', function (Blueprint $table): void {
            $table->string('basis', 500)->nullable()->after('member_role');
        });
    }

    public function down(): void
    {
        Schema::table('bac_committee_members', function (Blueprint $table): void {
            $table->dropColumn('basis');
        });
    }
};

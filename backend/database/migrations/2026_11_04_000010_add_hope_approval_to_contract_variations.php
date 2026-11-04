<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * IRR Sec. 71.1.1 and 71.2.1: increases beyond 10% of the original contract price, up to 20%, need the
 * HoPE's approval. The variation records that the approval was given, with its authority reference.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('contract_variations', function (Blueprint $table): void {
            $table->boolean('hope_approved')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('contract_variations', function (Blueprint $table): void {
            $table->dropColumn('hope_approved');
        });
    }
};

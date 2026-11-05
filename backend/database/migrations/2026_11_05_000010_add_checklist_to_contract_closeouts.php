<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The close-out checklist items confirmed when the contract was closed (contract.closeout_checklist). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('contract_closeouts', function (Blueprint $table): void {
            $table->json('checklist')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('contract_closeouts', function (Blueprint $table): void {
            $table->dropColumn('checklist');
        });
    }
};

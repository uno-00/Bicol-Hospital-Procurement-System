<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * IRR Sec. 90.1: Goods carry a warranty of at least 3 months (expendable supplies) or 1 year
 * (non-expendable), from acceptance, covered by retention money or a special bank guarantee of 1% to
 * 5%, released after the warranty lapses. The close-out records the kind, the end date and the rate.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('contract_closeouts', function (Blueprint $table): void {
            $table->string('warranty_kind', 24)->nullable();
            $table->date('warranty_until')->nullable();
            $table->decimal('retention_percent', 5, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('contract_closeouts', function (Blueprint $table): void {
            $table->dropColumn(['warranty_kind', 'warranty_until', 'retention_percent']);
        });
    }
};

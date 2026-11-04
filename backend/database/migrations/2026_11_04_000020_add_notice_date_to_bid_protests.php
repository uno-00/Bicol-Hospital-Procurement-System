<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * IRR Sec. 83.1 and 83.2 count the filing periods from the bidder's receipt of the BAC decision (or of the
 * denial of its request for reconsideration). That date is recorded with the filing.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bid_protests', function (Blueprint $table): void {
            $table->date('notified_on')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('bid_protests', function (Blueprint $table): void {
            $table->dropColumn('notified_on');
        });
    }
};

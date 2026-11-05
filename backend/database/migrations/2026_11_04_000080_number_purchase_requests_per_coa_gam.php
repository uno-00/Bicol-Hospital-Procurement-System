<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * COA Government Accounting Manual, Appendix 60: a Purchase Request is numbered 0000-00-0000 — serial
 * number (one series for each year), month, year. Numbers already issued keep their old form; the series
 * continues.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('numbering_schemes')->where('code', 'procurement.pr')->update(['format_template' => '{sequence:4}-{month}-{fiscal_year}', 'updated_at' => now()]);
    }

    public function down(): void
    {
        DB::table('numbering_schemes')->where('code', 'procurement.pr')->update(['format_template' => '{prefix}-{fiscal_year}-{sequence:4}', 'updated_at' => now()]);
    }
};

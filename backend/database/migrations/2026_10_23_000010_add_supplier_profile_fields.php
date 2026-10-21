<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Optional company profile details the supplier screens show. They are
 * descriptive profile data, not legal requirements; which of them become
 * mandatory is part of the required-document decision (questions A9).
 */
return new class extends Migration
{
    private const COLUMNS = ['city', 'province', 'contact_position', 'category', 'line_of_business', 'sec_dti_no', 'year_established', 'website'];

    public function up(): void
    {
        Schema::table('suppliers', function (Blueprint $table): void {
            $table->string('city', 128)->nullable()->after('address');
            $table->string('province', 128)->nullable()->after('city');
            $table->string('contact_position', 128)->nullable()->after('contact_name');
            $table->string('category', 128)->nullable()->after('organization_type');
            $table->string('line_of_business', 500)->nullable()->after('category');
            $table->string('sec_dti_no', 64)->nullable()->after('tin');
            $table->unsignedSmallInteger('year_established')->nullable()->after('sec_dti_no');
            $table->string('website', 255)->nullable()->after('contact_phone');
        });
    }

    public function down(): void
    {
        Schema::table('suppliers', function (Blueprint $table): void {
            $table->dropColumn(self::COLUMNS);
        });
    }
};

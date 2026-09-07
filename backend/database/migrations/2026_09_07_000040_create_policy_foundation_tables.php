<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('legal_policies', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 64)->unique();
            $table->string('title');
            $table->string('status', 16)->default('active');
            $table->timestamps();
        });

        Schema::create('legal_policy_versions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('legal_policy_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('version_number');
            $table->string('legal_source');
            $table->string('section_reference')->nullable();
            $table->date('effective_from')->nullable();
            $table->date('effective_to')->nullable();
            $table->string('status', 16)->default('draft');
            $table->foreignId('activated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('activated_at')->nullable();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->unique(['legal_policy_id', 'version_number']);
            $table->index(['legal_policy_id', 'status']);
            $table->index(['effective_from', 'effective_to']);
        });

        Schema::create('legal_rules', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('legal_policy_version_id')->constrained()->cascadeOnDelete();
            $table->string('parameter', 128);
            $table->json('value');
            $table->json('applicability')->nullable();
            $table->timestamps();

            $table->unique(['legal_policy_version_id', 'parameter']);
        });

        Schema::create('numbering_schemes', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 64)->unique();
            $table->string('name');
            $table->string('format_template');
            $table->string('scope', 32)->default('agency');
            $table->string('reset_period', 16)->default('fiscal_year');
            $table->json('config')->nullable();
            $table->string('status', 16)->default('active');
            $table->timestamps();
        });

        Schema::create('number_sequence_counters', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('numbering_scheme_id')->constrained()->cascadeOnDelete();
            $table->string('scope_key', 64);
            $table->unsignedBigInteger('current_value')->default(0);
            $table->timestamps();

            $table->unique(['numbering_scheme_id', 'scope_key']);
        });

        Schema::create('working_calendars', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 64)->unique();
            $table->string('name');
            $table->string('status', 16)->default('active');
            $table->timestamps();
        });

        Schema::create('calendar_entries', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('working_calendar_id')->constrained()->cascadeOnDelete();
            $table->date('entry_date');
            $table->string('entry_type', 32);
            $table->string('name');
            $table->date('effective_from');
            $table->date('effective_to')->nullable();
            $table->timestamps();

            $table->index(['working_calendar_id', 'entry_date']);
            $table->index(['effective_from', 'effective_to']);
        });

        Schema::create('reference_lists', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 64)->unique();
            $table->string('name');
            $table->string('status', 16)->default('active');
            $table->timestamps();
        });

        Schema::create('reference_list_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('reference_list_id')->constrained()->cascadeOnDelete();
            $table->string('code', 64);
            $table->string('label');
            $table->date('effective_from');
            $table->date('effective_to')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->unique(['reference_list_id', 'code', 'effective_from'], 'ref_list_items_list_code_from_uniq');
            $table->index(['reference_list_id', 'effective_from', 'effective_to'], 'ref_list_items_effective_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reference_list_items');
        Schema::dropIfExists('reference_lists');
        Schema::dropIfExists('calendar_entries');
        Schema::dropIfExists('working_calendars');
        Schema::dropIfExists('number_sequence_counters');
        Schema::dropIfExists('numbering_schemes');
        Schema::dropIfExists('legal_rules');
        Schema::dropIfExists('legal_policy_versions');
        Schema::dropIfExists('legal_policies');
    }
};

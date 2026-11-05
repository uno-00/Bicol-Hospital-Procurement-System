<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Who signs as each position on the printed forms (Chief Accountant on the CAF, Supply and/or Property
 * Custodian on the IAR, the HoPE on the NOA and contract, ...), from a date, on the basis of an office
 * order. A new designation ends the previous one; rows are never deleted, so a form printed for an
 * earlier date shows who held the position then.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('signatory_designations', function (Blueprint $table): void {
            $table->id();
            $table->string('position', 48);
            $table->foreignId('user_id')->constrained();
            $table->string('title')->nullable();
            $table->date('effective_from');
            $table->date('effective_to')->nullable();
            $table->string('basis');
            $table->foreignId('designated_by')->constrained('users');
            $table->foreignId('ended_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('ended_at')->nullable();
            $table->string('end_reason', 500)->nullable();
            $table->timestamps();
            $table->index(['position', 'effective_from']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('signatory_designations');
    }
};

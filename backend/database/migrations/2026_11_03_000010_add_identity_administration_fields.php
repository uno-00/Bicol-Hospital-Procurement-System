<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Account administration: the staff details the Users screens record, the reason for a lock or
 * disable, and on each role assignment its basis (the appointment or office order) and who
 * assigned or ended it. An ended assignment keeps its row; nothing is deleted.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('employee_number', 32)->nullable()->after('email');
            $table->string('position')->nullable()->after('employee_number');
            $table->string('phone', 32)->nullable()->after('position');
            $table->string('status_reason', 500)->nullable()->after('auth_status');
            $table->timestamp('status_changed_at')->nullable()->after('status_reason');
            $table->foreignId('created_by')->nullable()->after('status_changed_at')->constrained('users')->nullOnDelete();
        });

        Schema::table('user_roles', function (Blueprint $table): void {
            $table->string('basis')->nullable()->after('effective_to');
            $table->foreignId('assigned_by')->nullable()->after('basis')->constrained('users')->nullOnDelete();
            $table->foreignId('ended_by')->nullable()->after('assigned_by')->constrained('users')->nullOnDelete();
            $table->timestamp('ended_at')->nullable()->after('ended_by');
            $table->string('end_reason', 500)->nullable()->after('ended_at');
        });
    }

    public function down(): void
    {
        Schema::table('user_roles', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('assigned_by');
            $table->dropConstrainedForeignId('ended_by');
            $table->dropColumn(['basis', 'ended_at', 'end_reason']);
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('created_by');
            $table->dropColumn(['employee_number', 'position', 'phone', 'status_reason', 'status_changed_at']);
        });
    }
};

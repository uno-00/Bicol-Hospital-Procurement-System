<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * IRR Sec. 43: the BAC invites the COA and at least two observers (one from a private group of the
 * relevant sector, one from a CSO or PO) in writing, at least 5 calendar days ahead. An invitation is
 * evidence: kept, never edited or deleted.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('observer_invitations', function (Blueprint $table): void {
            $table->id();
            $table->char('procurement_activity_id', 26);
            $table->string('kind', 32);
            $table->string('name');
            $table->string('organization');
            $table->date('invited_on');
            $table->string('reference', 128);
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->index('procurement_activity_id');
        });

        $driver = Schema::getConnection()->getDriverName();

        foreach (['UPDATE' => 'observer_invitations_no_update', 'DELETE' => 'observer_invitations_no_delete'] as $event => $name) {
            if ($driver === 'mysql') {
                DB::unprepared("CREATE TRIGGER {$name} BEFORE {$event} ON observer_invitations FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'observer_invitations is append-only'");
            } elseif ($driver === 'sqlite') {
                DB::unprepared("CREATE TRIGGER {$name} BEFORE {$event} ON observer_invitations FOR EACH ROW BEGIN SELECT RAISE(ABORT, 'observer_invitations is append-only'); END");
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('observer_invitations');
    }
};

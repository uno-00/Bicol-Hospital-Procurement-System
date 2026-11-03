<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The supplier's receipt of the Notice of Award and the Notice to Proceed (the signed conforme),
 * and the PhilGEPS reference staff obtained after posting the award or the contract. Recorded
 * once by staff from evidence; BPMS neither sends the notices nor posts to PhilGEPS.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['awards' => 'noa', 'contracts' => 'ntp'] as $table => $notice) {
            Schema::table($table, function (Blueprint $blueprint) use ($notice): void {
                $blueprint->date("{$notice}_received_on")->nullable();
                $blueprint->string("{$notice}_received_by")->nullable();
                $blueprint->foreignId("{$notice}_receipt_recorded_by")->nullable()->constrained('users')->nullOnDelete();
                $blueprint->timestamp("{$notice}_receipt_recorded_at")->nullable();
                $blueprint->string('philgeps_notice_reference', 128)->nullable();
                $blueprint->foreignId('philgeps_notice_recorded_by')->nullable()->constrained('users')->nullOnDelete();
                $blueprint->timestamp('philgeps_notice_recorded_at')->nullable();
            });
        }

        $this->restoreSqliteProtections();
    }

    /**
     * SQLite rebuilds a table to add a foreign key, which drops its triggers. The protections of
     * 2026_10_21_000010 (no delete; a signed contract keeps its amount, terms and supplier) are put
     * back. MySQL keeps triggers across ALTER TABLE.
     */
    private function restoreSqliteProtections(): void
    {
        if (Schema::getConnection()->getDriverName() !== 'sqlite') {
            return;
        }

        foreach ([
            ['awards_no_delete', 'awards', 'DELETE', null, 'award records cannot be deleted'],
            ['contracts_no_delete', 'contracts', 'DELETE', null, 'contract records cannot be deleted'],
            ['contracts_signed_locked', 'contracts', 'UPDATE', 'OLD.content_hash IS NOT NULL AND (NEW.amount <> OLD.amount OR NEW.terms <> OLD.terms OR NEW.supplier_id <> OLD.supplier_id)', 'a signed contract cannot be changed'],
        ] as [$name, $table, $event, $condition, $message]) {
            $when = $condition === null ? '' : " WHEN {$condition}";
            DB::unprepared('DROP TRIGGER IF EXISTS '.$name);
            DB::unprepared("CREATE TRIGGER {$name} BEFORE {$event} ON {$table} FOR EACH ROW{$when} BEGIN SELECT RAISE(ABORT, '{$message}'); END");
        }
    }

    public function down(): void
    {
        foreach (['awards' => 'noa', 'contracts' => 'ntp'] as $table => $notice) {
            Schema::table($table, function (Blueprint $blueprint) use ($notice): void {
                $blueprint->dropConstrainedForeignId("{$notice}_receipt_recorded_by");
                $blueprint->dropConstrainedForeignId('philgeps_notice_recorded_by');
                $blueprint->dropColumn(["{$notice}_received_on", "{$notice}_received_by", "{$notice}_receipt_recorded_at", 'philgeps_notice_reference', 'philgeps_notice_recorded_at']);
            });
        }
    }
};

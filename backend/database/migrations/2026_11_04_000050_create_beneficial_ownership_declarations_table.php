<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * IRR Sec. 82: the bidder declares its beneficial owners. Each declaration is kept whole; a new one
 * replaces it for checking, and the earlier ones stay on record. Never edited or deleted.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('beneficial_ownership_declarations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('supplier_id')->constrained();
            $table->json('owners');
            $table->foreignId('declared_by')->constrained('supplier_accounts');
            $table->timestamp('declared_at');
            $table->timestamps();
            $table->index(['supplier_id', 'declared_at']);
        });

        $driver = Schema::getConnection()->getDriverName();

        foreach (['UPDATE' => 'bo_declarations_no_update', 'DELETE' => 'bo_declarations_no_delete'] as $event => $name) {
            if ($driver === 'mysql') {
                DB::unprepared("CREATE TRIGGER {$name} BEFORE {$event} ON beneficial_ownership_declarations FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'beneficial ownership declarations are append-only'");
            } elseif ($driver === 'sqlite') {
                DB::unprepared("CREATE TRIGGER {$name} BEFORE {$event} ON beneficial_ownership_declarations FOR EACH ROW BEGIN SELECT RAISE(ABORT, 'beneficial ownership declarations are append-only'); END");
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('beneficial_ownership_declarations');
    }
};

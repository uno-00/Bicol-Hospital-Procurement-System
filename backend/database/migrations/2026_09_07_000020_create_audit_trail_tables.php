<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('audit_events', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->unsignedBigInteger('sequence')->unique();
            $table->string('actor_type', 32);
            $table->string('actor_id', 64)->nullable();
            $table->string('action', 128);
            $table->string('entity_type', 64);
            $table->string('entity_id', 64);
            $table->foreignId('office_id')->nullable()->constrained()->nullOnDelete();
            $table->json('old_data')->nullable();
            $table->json('new_data')->nullable();
            $table->text('reason')->nullable();
            $table->string('request_id', 64)->nullable();
            $table->char('previous_hash', 64);
            $table->char('event_hash', 64);
            $table->timestamp('occurred_at');
            $table->timestamp('created_at')->useCurrent();

            $table->index(['entity_type', 'entity_id']);
            $table->index(['action', 'occurred_at']);
            $table->index('office_id');
            $table->index('occurred_at');
        });

        Schema::create('audit_checkpoints', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('sequence_end')->unique();
            $table->char('event_hash', 64);
            $table->string('note')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        if (Schema::getConnection()->getDriverName() === 'mysql') {
            DB::unprepared('
                CREATE TRIGGER audit_events_prevent_update
                BEFORE UPDATE ON audit_events
                FOR EACH ROW
                SIGNAL SQLSTATE "45000" SET MESSAGE_TEXT = "audit_events is append-only"
            ');

            DB::unprepared('
                CREATE TRIGGER audit_events_prevent_delete
                BEFORE DELETE ON audit_events
                FOR EACH ROW
                SIGNAL SQLSTATE "45000" SET MESSAGE_TEXT = "audit_events is append-only"
            ');

            DB::unprepared('
                CREATE TRIGGER audit_checkpoints_prevent_update
                BEFORE UPDATE ON audit_checkpoints
                FOR EACH ROW
                SIGNAL SQLSTATE "45000" SET MESSAGE_TEXT = "audit_checkpoints is append-only"
            ');

            DB::unprepared('
                CREATE TRIGGER audit_checkpoints_prevent_delete
                BEFORE DELETE ON audit_checkpoints
                FOR EACH ROW
                SIGNAL SQLSTATE "45000" SET MESSAGE_TEXT = "audit_checkpoints is append-only"
            ');
        }
    }

    public function down(): void
    {
        if (Schema::getConnection()->getDriverName() === 'mysql') {
            DB::unprepared('DROP TRIGGER IF EXISTS audit_events_prevent_update');
            DB::unprepared('DROP TRIGGER IF EXISTS audit_events_prevent_delete');
            DB::unprepared('DROP TRIGGER IF EXISTS audit_checkpoints_prevent_update');
            DB::unprepared('DROP TRIGGER IF EXISTS audit_checkpoints_prevent_delete');
        }

        Schema::dropIfExists('audit_checkpoints');
        Schema::dropIfExists('audit_events');
    }
};

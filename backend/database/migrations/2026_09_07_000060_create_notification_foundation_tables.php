<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notification_templates', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 64)->unique();
            $table->string('name');
            $table->string('subject_template');
            $table->text('body_template');
            $table->string('status', 16)->default('active');
            $table->timestamps();
        });

        Schema::create('notification_event_mappings', function (Blueprint $table): void {
            $table->id();
            $table->string('event_type', 128)->unique();
            $table->foreignId('notification_template_id')->constrained();
            $table->json('channels');
            $table->string('recipient_rule', 128);
            $table->boolean('enabled')->default(true);
            $table->timestamps();
        });

        Schema::create('notifications', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('event_type', 128);
            $table->string('recipient_type', 32);
            $table->unsignedBigInteger('recipient_id');
            $table->string('entity_type', 64)->nullable();
            $table->string('entity_id', 64)->nullable();
            $table->foreignId('office_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title');
            $table->text('body');
            $table->string('action_path')->nullable();
            $table->string('status', 16)->default('unread');
            $table->timestamp('read_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['recipient_type', 'recipient_id', 'status'], 'notifications_recipient_status_idx');
            $table->index('created_at');
        });

        Schema::create('notification_deliveries', function (Blueprint $table): void {
            $table->id();
            $table->char('notification_id', 26);
            $table->string('channel', 32);
            $table->string('status', 16);
            $table->timestamp('attempted_at')->nullable();
            $table->string('provider_reference')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('notification_id')->references('id')->on('notifications')->cascadeOnDelete();
            $table->index(['notification_id', 'channel'], 'notif_deliveries_notif_channel_idx');
        });

        Schema::create('deadline_reminder_rules', function (Blueprint $table): void {
            $table->id();
            $table->string('entity_type', 64);
            $table->json('offset_days');
            $table->foreignId('notification_template_id')->constrained();
            $table->string('event_type', 128);
            $table->boolean('enabled')->default(true);
            $table->timestamps();

            $table->unique('entity_type');
        });

        Schema::create('platform_deadline_probes', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('title');
            $table->timestamp('due_at');
            $table->foreignId('office_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index('due_at');
        });

        Schema::create('deadline_reminder_firings', function (Blueprint $table): void {
            $table->id();
            $table->char('platform_deadline_probe_id', 26);
            $table->unsignedInteger('offset_days');
            $table->timestamp('fired_at');
            $table->char('notification_id', 26)->nullable();

            $table->foreign('platform_deadline_probe_id')->references('id')->on('platform_deadline_probes')->cascadeOnDelete();
            $table->unique(['platform_deadline_probe_id', 'offset_days'], 'deadline_firings_probe_offset_uniq');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('deadline_reminder_firings');
        Schema::dropIfExists('platform_deadline_probes');
        Schema::dropIfExists('deadline_reminder_rules');
        Schema::dropIfExists('notification_deliveries');
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('notification_event_mappings');
        Schema::dropIfExists('notification_templates');
    }
};

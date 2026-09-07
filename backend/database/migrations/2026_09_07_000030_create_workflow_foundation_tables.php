<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workflow_definitions', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 64);
            $table->unsignedInteger('version');
            $table->string('name');
            $table->string('status', 16)->default('active');
            $table->json('definition');
            $table->timestamps();

            $table->unique(['code', 'version']);
        });

        Schema::create('workflow_instances', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->foreignId('workflow_definition_id')->constrained();
            $table->unsignedInteger('definition_version');
            $table->string('entity_type', 64);
            $table->string('entity_id', 64);
            $table->string('current_state', 64);
            $table->foreignId('office_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->unique(['entity_type', 'entity_id']);
            $table->index('current_state');
        });

        Schema::create('workflow_transitions', function (Blueprint $table): void {
            $table->id();
            $table->char('workflow_instance_id', 26);
            $table->string('transition_code', 64);
            $table->string('from_state', 64);
            $table->string('to_state', 64);
            $table->string('actor_type', 32);
            $table->string('actor_id', 64)->nullable();
            $table->text('reason')->nullable();
            $table->timestamp('occurred_at');
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances')->cascadeOnDelete();
            $table->index(['workflow_instance_id', 'occurred_at']);
        });

        Schema::create('workflow_assignments', function (Blueprint $table): void {
            $table->id();
            $table->char('workflow_instance_id', 26);
            $table->string('assignee_type', 32);
            $table->string('assignee_id', 64);
            $table->timestamp('assigned_at');
            $table->timestamp('completed_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances')->cascadeOnDelete();
        });

        Schema::create('gate_results', function (Blueprint $table): void {
            $table->id();
            $table->char('workflow_instance_id', 26);
            $table->string('transition_code', 64);
            $table->string('gate_code', 64);
            $table->string('outcome', 32);
            $table->string('message');
            $table->json('details')->nullable();
            $table->unsignedBigInteger('workflow_transition_id')->nullable();
            $table->timestamp('evaluated_at');
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances')->cascadeOnDelete();
            $table->foreign('workflow_transition_id')->references('id')->on('workflow_transitions')->nullOnDelete();
        });

        Schema::create('gate_overrides', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('gate_result_id')->constrained()->cascadeOnDelete();
            $table->foreignId('overridden_by')->constrained('users');
            $table->text('reason');
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('platform_probe_records', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('workflow_instance_id', 26)->unique();
            $table->string('title');
            $table->foreignId('office_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_probe_records');
        Schema::dropIfExists('gate_overrides');
        Schema::dropIfExists('gate_results');
        Schema::dropIfExists('workflow_assignments');
        Schema::dropIfExists('workflow_transitions');
        Schema::dropIfExists('workflow_instances');
        Schema::dropIfExists('workflow_definitions');
    }
};

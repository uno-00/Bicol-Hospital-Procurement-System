<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('document_artifacts', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('owner_type', 64);
            $table->string('owner_id', 64);
            $table->string('document_type', 64);
            $table->string('classification', 32)->default('internal');
            $table->string('retention_category', 64)->nullable();
            $table->string('title');
            $table->foreignId('office_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->index(['owner_type', 'owner_id']);
        });

        Schema::create('document_versions', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('document_artifact_id', 26);
            $table->unsignedInteger('version_number');
            $table->string('storage_disk', 32);
            $table->string('object_key');
            $table->string('original_filename');
            $table->string('mime_type', 127);
            $table->string('file_hash', 64);
            $table->unsignedBigInteger('size_bytes');
            $table->string('status', 32);
            $table->string('scan_result', 32)->nullable();
            $table->text('scan_details')->nullable();
            $table->char('superseded_by_id', 26)->nullable();
            $table->text('supersede_reason')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();

            $table->foreign('document_artifact_id')->references('id')->on('document_artifacts')->cascadeOnDelete();
            $table->unique(['document_artifact_id', 'version_number'], 'doc_versions_artifact_num_uniq');
            $table->index('status');
        });

        Schema::create('document_access_events', function (Blueprint $table): void {
            $table->id();
            $table->char('document_version_id', 26);
            $table->string('actor_type', 32);
            $table->string('actor_id', 64)->nullable();
            $table->string('action', 32);
            $table->string('request_id', 64)->nullable();
            $table->timestamp('occurred_at');

            $table->foreign('document_version_id')->references('id')->on('document_versions')->cascadeOnDelete();
            $table->index(['document_version_id', 'occurred_at'], 'doc_access_ver_occurred_idx');
        });

        Schema::create('platform_document_probes', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('document_artifact_id', 26)->unique();
            $table->char('workflow_instance_id', 26)->unique();
            $table->string('title');
            $table->foreignId('office_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->foreign('document_artifact_id')->references('id')->on('document_artifacts')->cascadeOnDelete();
            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_document_probes');
        Schema::dropIfExists('document_access_events');
        Schema::dropIfExists('document_versions');
        Schema::dropIfExists('document_artifacts');
    }
};

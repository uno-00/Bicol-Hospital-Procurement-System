<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('offices', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('parent_id')->nullable()->constrained('offices')->nullOnDelete();
            $table->string('code', 32)->unique();
            $table->string('name');
            $table->string('type', 32);
            $table->string('status', 16)->default('active');
            $table->timestamps();
        });

        Schema::create('permissions', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 128)->unique();
            $table->string('name');
            $table->boolean('requires_step_up')->default(false);
            $table->boolean('forbidden_for_platform_admin')->default(false);
            $table->timestamps();
        });

        Schema::create('roles', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 64)->unique();
            $table->string('name');
            $table->boolean('is_platform_admin')->default(false);
            $table->string('status', 16)->default('active');
            $table->timestamps();
        });

        Schema::create('role_permissions', function (Blueprint $table): void {
            $table->foreignId('role_id')->constrained()->cascadeOnDelete();
            $table->foreignId('permission_id')->constrained()->cascadeOnDelete();
            $table->primary(['role_id', 'permission_id']);
        });

        Schema::create('user_roles', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('role_id')->constrained()->cascadeOnDelete();
            $table->date('effective_from');
            $table->date('effective_to')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'effective_from', 'effective_to']);
        });

        Schema::create('user_office_scopes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('office_id')->nullable()->constrained()->nullOnDelete();
            $table->string('scope_type', 32);
            $table->date('effective_from');
            $table->date('effective_to')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'effective_from', 'effective_to']);
        });

        Schema::create('modules', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 64)->unique();
            $table->string('name');
            $table->boolean('is_enabled')->default(true);
            $table->timestamps();
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->foreignId('office_id')->nullable()->after('id')->constrained()->nullOnDelete();
            $table->string('auth_status', 16)->default('active')->after('password');
        });

        Schema::create('suppliers', function (Blueprint $table): void {
            $table->id();
            $table->string('legal_name');
            $table->string('status', 16)->default('pending');
            $table->timestamps();
        });

        Schema::create('supplier_accounts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->string('email')->unique();
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->string('auth_status', 16)->default('pending');
            $table->rememberToken();
            $table->timestamps();
        });

        Schema::table('sessions', function (Blueprint $table): void {
            $table->foreignId('supplier_account_id')->nullable()->after('user_id')->constrained()->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('sessions', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('supplier_account_id');
        });

        Schema::dropIfExists('supplier_accounts');
        Schema::dropIfExists('suppliers');

        Schema::table('users', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('office_id');
            $table->dropColumn('auth_status');
        });

        Schema::dropIfExists('modules');
        Schema::dropIfExists('user_office_scopes');
        Schema::dropIfExists('user_roles');
        Schema::dropIfExists('role_permissions');
        Schema::dropIfExists('roles');
        Schema::dropIfExists('permissions');
        Schema::dropIfExists('offices');
    }
};

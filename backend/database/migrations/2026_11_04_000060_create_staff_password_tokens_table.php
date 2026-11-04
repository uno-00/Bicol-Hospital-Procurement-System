<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Single-use, one-hour codes for a staff member who forgot their password. Only the hash is kept. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('staff_password_tokens', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained();
            $table->char('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('used_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('staff_password_tokens');
    }
};

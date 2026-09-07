<?php

declare(strict_types=1);

namespace App\Models;

use App\Domain\Identity\AuthStatus;
use Database\Factories\SupplierAccountFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['supplier_id', 'email', 'password', 'auth_status'])]
#[Hidden(['password', 'remember_token'])]
class SupplierAccount extends Authenticatable
{
    /** @use HasFactory<SupplierAccountFactory> */
    use HasFactory, Notifiable;

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'auth_status' => AuthStatus::class,
        ];
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function isAuthenticatable(): bool
    {
        return $this->auth_status === AuthStatus::Active;
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A supplier's declaration of its beneficial owners (IRR Sec. 82). Append-only. */
class BeneficialOwnershipDeclaration extends Model
{
    protected $fillable = ['supplier_id', 'owners', 'declared_by', 'declared_at'];

    protected function casts(): array
    {
        return ['owners' => 'array', 'declared_at' => 'datetime'];
    }

    public static function latestFor(int $supplierId): ?self
    {
        return self::query()->where('supplier_id', $supplierId)->orderByDesc('declared_at')->orderByDesc('id')->first();
    }
}

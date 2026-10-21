<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Supplier extends Model
{
    /** @use HasFactory<\Database\Factories\SupplierFactory> */
    use HasFactory;

    protected $fillable = [
        'legal_name',
        'status',
        'business_number',
        'trade_name',
        'tin',
        'organization_type',
        'address',
        'contact_name',
        'contact_email',
        'contact_phone',
        'philgeps_reference',
        'city',
        'province',
        'contact_position',
        'category',
        'line_of_business',
        'sec_dti_no',
        'year_established',
        'website',
        'eligibility_status',
        'review_note',
        'reviewed_by',
        'reviewed_at',
        'submitted_at',
        'record_version',
    ];

    protected function casts(): array
    {
        return ['reviewed_at' => 'datetime', 'submitted_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function accounts(): HasMany
    {
        return $this->hasMany(SupplierAccount::class);
    }

    public function documents(): HasMany
    {
        return $this->hasMany(SupplierDocument::class);
    }

    public function statusEvents(): HasMany
    {
        return $this->hasMany(SupplierStatusEvent::class);
    }
}

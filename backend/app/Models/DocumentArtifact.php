<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

final class DocumentArtifact extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'owner_type',
        'owner_id',
        'document_type',
        'classification',
        'retention_category',
        'title',
        'office_id',
        'record_version',
    ];

    /** @return HasMany<DocumentVersion, $this> */
    public function versions(): HasMany
    {
        return $this->hasMany(DocumentVersion::class);
    }

    /** @return HasOne<DocumentVersion, $this> */
    public function latestVersion(): HasOne
    {
        return $this->hasOne(DocumentVersion::class)->latestOfMany('version_number');
    }

    public function currentApprovedVersion(): ?DocumentVersion
    {
        return $this->versions()
            ->where('status', 'approved')
            ->orderByDesc('version_number')
            ->first();
    }
}

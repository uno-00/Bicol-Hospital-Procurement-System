<?php

declare(strict_types=1);

namespace App\Models;

use App\Domain\Document\DocumentVersionStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class DocumentVersion extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'document_artifact_id',
        'version_number',
        'storage_disk',
        'object_key',
        'original_filename',
        'mime_type',
        'file_hash',
        'size_bytes',
        'status',
        'scan_result',
        'scan_details',
        'superseded_by_id',
        'supersede_reason',
        'created_by',
        'approved_by',
        'approved_at',
        'record_version',
    ];

    protected function casts(): array
    {
        return [
            'status' => DocumentVersionStatus::class,
            'approved_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<DocumentArtifact, $this> */
    public function artifact(): BelongsTo
    {
        return $this->belongsTo(DocumentArtifact::class, 'document_artifact_id');
    }

    /** @return BelongsTo<User, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** @return BelongsTo<User, $this> */
    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    /** @return HasMany<DocumentAccessEvent, $this> */
    public function accessEvents(): HasMany
    {
        return $this->hasMany(DocumentAccessEvent::class);
    }
}

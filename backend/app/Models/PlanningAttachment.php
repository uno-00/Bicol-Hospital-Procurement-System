<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A document attached to a Phase 1 record (Budget Call, proposal, DBM package). */
class PlanningAttachment extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'owner_type',
        'owner_id',
        'kind',
        'review_by',
        'document_artifact_id',
        'created_by',
    ];

    public function artifact(): BelongsTo
    {
        return $this->belongsTo(DocumentArtifact::class, 'document_artifact_id');
    }
}

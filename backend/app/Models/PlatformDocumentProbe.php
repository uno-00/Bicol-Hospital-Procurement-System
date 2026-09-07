<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class PlatformDocumentProbe extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'document_artifact_id',
        'workflow_instance_id',
        'title',
        'office_id',
        'created_by',
    ];

    /** @return BelongsTo<DocumentArtifact, $this> */
    public function documentArtifact(): BelongsTo
    {
        return $this->belongsTo(DocumentArtifact::class);
    }

    /** @return BelongsTo<WorkflowInstance, $this> */
    public function workflowInstance(): BelongsTo
    {
        return $this->belongsTo(WorkflowInstance::class);
    }
}

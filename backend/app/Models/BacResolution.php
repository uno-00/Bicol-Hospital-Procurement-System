<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BacResolution extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'bac_resolutions';

    protected $fillable = ['id', 'business_number', 'resolution_type', 'procurement_activity_id', 'bac_meeting_id', 'title', 'body', 'workflow_instance_id', 'content_hash', 'approved_at', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['approved_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function workflowInstance(): BelongsTo
    {
        return $this->belongsTo(WorkflowInstance::class);
    }
}

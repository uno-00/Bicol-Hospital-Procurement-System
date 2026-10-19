<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MycaRequest extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'myca_requests';

    protected $fillable = ['id', 'business_number', 'fiscal_year', 'office_id', 'project_proposal_id', 'title', 'total_amount', 'year_amounts', 'justification', 'workflow_instance_id', 'issuance_reference', 'issuing_authority', 'issued_on', 'valid_from', 'valid_to', 'evidence_artifact_id', 'issuance_recorded_by', 'issuance_recorded_at', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['fiscal_year' => 'integer', 'total_amount' => 'decimal:2', 'year_amounts' => 'array', 'issued_on' => 'date:Y-m-d', 'valid_from' => 'date:Y-m-d', 'valid_to' => 'date:Y-m-d', 'issuance_recorded_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function workflowInstance(): BelongsTo
    {
        return $this->belongsTo(WorkflowInstance::class);
    }
}

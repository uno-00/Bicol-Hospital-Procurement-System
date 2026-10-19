<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FinalPpmp extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'fiscal_year', 'office_id', 'business_number', 'version_number', 'supersedes_id', 'revision_note', 'workflow_instance_id', 'source_app_version_id', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['fiscal_year' => 'integer', 'version_number' => 'integer', 'record_version' => 'integer'];
    }

    public function items(): HasMany
    {
        return $this->hasMany(FinalPpmpItem::class)->orderBy('line_number');
    }

    public function workflowInstance(): BelongsTo
    {
        return $this->belongsTo(WorkflowInstance::class);
    }

    public function supersededBy(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(self::class, 'supersedes_id');
    }
}

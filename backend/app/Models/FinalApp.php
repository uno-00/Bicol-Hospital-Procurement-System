<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FinalApp extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'fiscal_year', 'version_number', 'business_number', 'supersedes_id', 'revision_note', 'source_final_ppmp_ids', 'workflow_instance_id', 'content_hash', 'locked_by', 'locked_at', 'created_by', 'record_version'];

    protected function casts(): array
    {
        return ['fiscal_year' => 'integer', 'version_number' => 'integer', 'source_final_ppmp_ids' => 'array', 'locked_at' => 'datetime', 'record_version' => 'integer'];
    }

    public function items(): HasMany
    {
        return $this->hasMany(FinalAppItem::class)->orderBy('line_number');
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

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WorkflowInstance extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'workflow_definition_id',
        'definition_version',
        'entity_type',
        'entity_id',
        'current_state',
        'office_id',
        'record_version',
    ];

    protected function casts(): array
    {
        return [
            'record_version' => 'integer',
        ];
    }

    public function definition(): BelongsTo
    {
        return $this->belongsTo(WorkflowDefinition::class, 'workflow_definition_id');
    }

    public function transitions(): HasMany
    {
        return $this->hasMany(WorkflowTransitionHistory::class, 'workflow_instance_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(WorkflowAssignment::class, 'workflow_instance_id');
    }

    public function gateResults(): HasMany
    {
        return $this->hasMany(GateResult::class, 'workflow_instance_id');
    }
}

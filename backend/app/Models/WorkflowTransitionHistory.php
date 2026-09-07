<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WorkflowTransitionHistory extends Model
{
    public $timestamps = false;

    protected $table = 'workflow_transitions';

    protected $fillable = [
        'workflow_instance_id',
        'transition_code',
        'from_state',
        'to_state',
        'actor_type',
        'actor_id',
        'reason',
        'occurred_at',
    ];

    protected function casts(): array
    {
        return [
            'occurred_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    public function instance(): BelongsTo
    {
        return $this->belongsTo(WorkflowInstance::class, 'workflow_instance_id');
    }

    public function gateResults(): HasMany
    {
        return $this->hasMany(GateResult::class, 'workflow_transition_id');
    }
}

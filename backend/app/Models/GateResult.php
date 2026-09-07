<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class GateResult extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'workflow_instance_id',
        'transition_code',
        'gate_code',
        'outcome',
        'message',
        'details',
        'workflow_transition_id',
        'evaluated_at',
    ];

    protected function casts(): array
    {
        return [
            'details' => 'array',
            'evaluated_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    public function instance(): BelongsTo
    {
        return $this->belongsTo(WorkflowInstance::class, 'workflow_instance_id');
    }

    public function override(): HasOne
    {
        return $this->hasOne(GateOverride::class);
    }
}

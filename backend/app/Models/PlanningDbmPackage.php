<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PlanningDbmPackage extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'budget_call_id',
        'app_version_id',
        'ppmp_version_id',
        'bp202_wfp_package_id',
        'status',
        'manifest',
        'manifest_hash',
        'prepared_by',
        'prepared_at',
        'external_reference',
        'external_submitted_on',
        'external_remarks',
        'external_recorded_by',
        'external_recorded_at',
        'record_version',
        'evidence_artifact_id',
        'details',
    ];

    protected function casts(): array
    {
        return [
            'manifest' => 'array',
            'details' => 'array',
            'prepared_at' => 'datetime',
            'external_submitted_on' => 'date',
            'external_recorded_at' => 'datetime',
            'record_version' => 'integer',
        ];
    }

    public function appVersion(): BelongsTo
    {
        return $this->belongsTo(AppVersion::class);
    }
}

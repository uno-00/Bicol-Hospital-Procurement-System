<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ReportRun extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $table = 'report_runs';

    protected $fillable = ['id', 'report_code', 'filters', 'format', 'row_count', 'run_by', 'run_at'];

    protected function casts(): array
    {
        return ['filters' => 'array', 'run_at' => 'datetime'];
    }
}

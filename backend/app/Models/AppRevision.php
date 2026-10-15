<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AppRevision extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'app_version_id',
        'supersedes_app_version_id',
        'reason',
        'created_by',
    ];
}

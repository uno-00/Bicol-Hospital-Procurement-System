<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProcurementAssignmentDeclaration extends Model
{
    public $timestamps = false;

    protected $table = 'procurement_assignment_declarations';

    protected $fillable = ['procurement_assignment_id', 'declaration', 'statement', 'declared_by', 'declared_at'];

    protected function casts(): array
    {
        return ['declared_at' => 'datetime'];
    }
}

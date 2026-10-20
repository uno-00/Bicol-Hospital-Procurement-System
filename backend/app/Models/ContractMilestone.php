<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContractMilestone extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'contract_milestones';

    protected $fillable = ['id', 'contract_id', 'sequence', 'title', 'deliverable', 'due_on', 'responsible', 'status', 'created_by'];

    protected function casts(): array
    {
        return ['sequence' => 'integer', 'due_on' => 'date:Y-m-d'];
    }
}

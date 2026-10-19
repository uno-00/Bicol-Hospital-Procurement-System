<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FinalAppItem extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'final_app_id', 'line_number', 'final_ppmp_id', 'final_ppmp_item_id', 'division_id', 'office_id', 'description', 'category', 'mode_label', 'abc', 'quarter', 'fund_id', 'project_proposal_id'];

    protected function casts(): array
    {
        return ['line_number' => 'integer', 'abc' => 'decimal:2'];
    }

}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FinalPpmpItem extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'final_ppmp_id', 'line_number', 'office_id', 'description', 'category', 'unit', 'quantity', 'unit_cost', 'amount', 'expense_class', 'fund_id', 'quarter', 'mode_label', 'project_proposal_id', 'app_item_id'];

    protected function casts(): array
    {
        return ['line_number' => 'integer', 'quantity' => 'decimal:2', 'unit_cost' => 'decimal:2', 'amount' => 'decimal:2'];
    }

}

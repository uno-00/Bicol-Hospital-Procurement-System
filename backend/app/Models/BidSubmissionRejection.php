<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidSubmissionRejection extends Model
{
    public $timestamps = false;

    protected $table = 'bid_submission_rejections';

    protected $fillable = ['procurement_activity_id', 'supplier_id', 'attempted_at', 'reason'];

    protected function casts(): array
    {
        return ['attempted_at' => 'datetime'];
    }
}

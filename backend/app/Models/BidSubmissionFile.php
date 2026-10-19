<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidSubmissionFile extends Model
{
    protected $table = 'bid_submission_files';

    protected $fillable = ['bid_submission_id', 'original_filename', 'object_key', 'ciphertext_sha256', 'size_bytes'];

    protected function casts(): array
    {
        return [];
    }
}

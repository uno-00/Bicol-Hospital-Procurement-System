<?php

declare(strict_types=1);

namespace App\Console\Commands;

use Illuminate\Console\Command;

/** Prints a new sealed-bid key for BID_SEALING_KEY. It is shown once and never stored by BPMS. */
final class SealingKeyCommand extends Command
{
    protected $signature = 'bpms:sealing-key';

    protected $description = 'Generate a key for sealed bids (BID_KEY_CUSTODY=dedicated_key)';

    public function handle(): int
    {
        $this->line('BID_KEY_CUSTODY=dedicated_key');
        $this->line('BID_SEALING_KEY=base64:'.base64_encode(random_bytes(32)));
        $this->warn('Put both lines in the server .env. Keep a copy of the key offline, apart from the database backups: without it, sealed bids cannot be opened.');

        return self::SUCCESS;
    }
}

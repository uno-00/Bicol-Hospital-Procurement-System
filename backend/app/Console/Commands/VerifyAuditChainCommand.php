<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Application\Audit\AuditChainVerifier;
use Illuminate\Console\Command;

final class VerifyAuditChainCommand extends Command
{
    protected $signature = 'audit:verify-chain
                            {--from= : First sequence to verify}
                            {--to= : Last sequence to verify}
                            {--checkpoint : Write a checkpoint when verification succeeds}
                            {--note= : Optional checkpoint note}';

    protected $description = 'Verify the SHA-256 audit hash chain';

    public function handle(AuditChainVerifier $verifier): int
    {
        $from = $this->option('from') !== null ? (int) $this->option('from') : null;
        $to = $this->option('to') !== null ? (int) $this->option('to') : null;

        $result = $verifier->verify($from, $to);

        if ($result['valid']) {
            $this->info($result['message']);

            if ($this->option('checkpoint')) {
                if ($result['checked'] === 0) {
                    $this->warn('No checkpoint written: the audit chain is empty.');
                } else {
                    $result = $verifier->writeCheckpoint($this->option('note'));
                    $checkpoint = $result['checkpoint'];

                    if ($result['created']) {
                        $this->info('Checkpoint written at sequence '.$checkpoint->sequence_end.'.');
                    } else {
                        $this->comment('Checkpoint already exists at sequence '.$checkpoint->sequence_end.'.');
                    }
                }
            }

            return self::SUCCESS;
        }

        $this->error($result['message']);

        if ($result['first_invalid_sequence'] !== null) {
            $this->line('First invalid sequence: '.$result['first_invalid_sequence']);
        }

        return self::FAILURE;
    }
}

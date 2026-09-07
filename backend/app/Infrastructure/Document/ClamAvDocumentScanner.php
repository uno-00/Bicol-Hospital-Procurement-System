<?php

declare(strict_types=1);

namespace App\Infrastructure\Document;

use App\Domain\Document\DocumentScanner;
use App\Domain\Document\ScanOutcome;
use App\Domain\Document\ScanResult;
use Symfony\Component\Process\Process;

final class ClamAvDocumentScanner implements DocumentScanner
{
    public function __construct(private readonly string $binary) {}

    public function scan(string $absolutePath): ScanResult
    {
        if (! is_file($absolutePath)) {
            return new ScanResult(ScanOutcome::Error, 'File not found for scanning.');
        }

        $process = new Process([$this->binary, '--no-summary', $absolutePath]);
        $process->run();

        if ($process->getExitCode() === 0) {
            return new ScanResult(ScanOutcome::Clean);
        }

        if ($process->getExitCode() === 1) {
            return new ScanResult(ScanOutcome::Infected, trim($process->getOutput()."\n".$process->getErrorOutput()));
        }

        return new ScanResult(
            ScanOutcome::Error,
            trim($process->getErrorOutput()) ?: 'ClamAV scan failed.',
        );
    }
}

<?php

declare(strict_types=1);

namespace App\Infrastructure\Document;

use App\Domain\Document\DocumentScanner;
use App\Domain\Document\ScanOutcome;
use App\Domain\Document\ScanResult;

final class NullDocumentScanner implements DocumentScanner
{
    public function scan(string $absolutePath): ScanResult
    {
        $contents = @file_get_contents($absolutePath);

        if ($contents !== false && str_contains($contents, 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE')) {
            return new ScanResult(ScanOutcome::Infected, 'EICAR test signature detected.');
        }

        return new ScanResult(ScanOutcome::Clean);
    }
}

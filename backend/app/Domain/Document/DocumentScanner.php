<?php

declare(strict_types=1);

namespace App\Domain\Document;

interface DocumentScanner
{
    public function scan(string $absolutePath): ScanResult;
}

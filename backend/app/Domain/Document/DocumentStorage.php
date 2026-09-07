<?php

declare(strict_types=1);

namespace App\Domain\Document;

interface DocumentStorage
{
    public function diskName(): string;

    public function put(string $objectKey, string $contents): void;

    public function get(string $objectKey): string;

    public function exists(string $objectKey): bool;

    public function absolutePath(string $objectKey): string;
}

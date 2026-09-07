<?php

declare(strict_types=1);

namespace App\Infrastructure\Document;

use App\Domain\Document\DocumentStorage;
use Illuminate\Support\Facades\Storage;

final class FilesystemDocumentStorage implements DocumentStorage
{
    public function __construct(private readonly string $disk) {}

    public function diskName(): string
    {
        return $this->disk;
    }

    public function put(string $objectKey, string $contents): void
    {
        Storage::disk($this->disk)->put($objectKey, $contents);
    }

    public function get(string $objectKey): string
    {
        $contents = Storage::disk($this->disk)->get($objectKey);

        if ($contents === null) {
            throw new \RuntimeException('Document object not found: '.$objectKey);
        }

        return $contents;
    }

    public function exists(string $objectKey): bool
    {
        return Storage::disk($this->disk)->exists($objectKey);
    }

    public function absolutePath(string $objectKey): string
    {
        return Storage::disk($this->disk)->path($objectKey);
    }
}

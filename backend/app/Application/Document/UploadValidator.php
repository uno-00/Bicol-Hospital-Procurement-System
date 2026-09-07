<?php

declare(strict_types=1);

namespace App\Application\Document;

use App\Support\Api\Exceptions\BusinessValidationException;
use Illuminate\Http\UploadedFile;

final class UploadValidator
{
    /** @param  list<string>  $allowedExtensions */
    public function __construct(
        private readonly int $maxSizeBytes,
        private readonly array $allowedExtensions,
    ) {}

    public function validate(UploadedFile $file): void
    {
        if (! $file->isValid()) {
            throw new BusinessValidationException(
                'UPLOAD_INVALID',
                'The uploaded file is invalid.',
                ['file' => ['Upload failed.']],
            );
        }

        if ($file->getSize() > $this->maxSizeBytes) {
            throw new BusinessValidationException(
                'UPLOAD_TOO_LARGE',
                'The uploaded file exceeds the allowed size.',
                ['file' => ['File is too large.']],
            );
        }

        $originalName = $file->getClientOriginalName();
        $sanitized = $this->sanitizeFilename($originalName);
        $extension = strtolower(pathinfo($sanitized, PATHINFO_EXTENSION));

        if ($extension === '' || ! in_array($extension, $this->allowedExtensions, true)) {
            throw new BusinessValidationException(
                'UPLOAD_TYPE_NOT_ALLOWED',
                'This file type is not allowed.',
                ['file' => ['File type is not permitted.']],
            );
        }

        $detectedMime = $file->getMimeType() ?? 'application/octet-stream';

        if (! $this->mimeMatchesExtension($extension, $detectedMime)) {
            throw new BusinessValidationException(
                'UPLOAD_MIME_MISMATCH',
                'The file content does not match its declared type.',
                ['file' => ['File signature or MIME type is not allowed.']],
            );
        }

        $this->assertMagicSignature($file->getRealPath() ?: '', $extension);
    }

    public function sanitizeFilename(string $filename): string
    {
        $basename = basename(str_replace('\\', '/', $filename));
        $basename = preg_replace('/[\x00-\x1f\x7f]/', '', $basename) ?? 'upload.bin';
        $basename = trim($basename, ". \t\n\r\0\x0B");

        if ($basename === '' || $basename === '.' || $basename === '..') {
            return 'upload.bin';
        }

        return mb_substr($basename, 0, 255);
    }

    private function mimeMatchesExtension(string $extension, string $mime): bool
    {
        $map = [
            'pdf' => ['application/pdf'],
            'png' => ['image/png'],
            'jpg' => ['image/jpeg'],
            'jpeg' => ['image/jpeg'],
            'doc' => ['application/msword'],
            'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
            'xls' => ['application/vnd.ms-excel'],
            'xlsx' => ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        ];

        return in_array($mime, $map[$extension] ?? [], true)
            || $mime === 'application/octet-stream';
    }

    private function assertMagicSignature(string $path, string $extension): void
    {
        if ($path === '' || ! is_readable($path)) {
            return;
        }

        $handle = fopen($path, 'rb');

        if ($handle === false) {
            return;
        }

        $header = fread($handle, 8) ?: '';
        fclose($handle);

        $valid = match ($extension) {
            'pdf' => str_starts_with($header, '%PDF'),
            'png' => str_starts_with($header, "\x89PNG\r\n\x1a\n"),
            'jpg', 'jpeg' => str_starts_with($header, "\xFF\xD8\xFF"),
            default => true,
        };

        if (! $valid) {
            throw new BusinessValidationException(
                'UPLOAD_SIGNATURE_MISMATCH',
                'The file content does not match its declared type.',
                ['file' => ['File signature is not valid for the declared type.']],
            );
        }
    }
}

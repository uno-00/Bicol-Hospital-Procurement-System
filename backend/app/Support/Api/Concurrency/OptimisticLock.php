<?php

declare(strict_types=1);

namespace App\Support\Api\Concurrency;

use App\Support\Api\Exceptions\ConflictException;

final class OptimisticLock
{
    public static function assertMatch(int $currentVersion, ?string $ifMatchHeader): void
    {
        if ($ifMatchHeader === null || $ifMatchHeader === '') {
            throw new ConflictException(
                'VERSION_REQUIRED',
                'If-Match header is required for this update.',
            );
        }

        $expected = self::parseVersion($ifMatchHeader);

        if ($expected !== $currentVersion) {
            throw new ConflictException(
                'VERSION_CONFLICT',
                'The record was modified by another user. Refresh and try again.',
                ['expected_version' => $expected, 'current_version' => $currentVersion],
            );
        }
    }

    public static function parseVersion(string $ifMatchHeader): int
    {
        $value = trim($ifMatchHeader);

        if (str_starts_with($value, 'W/')) {
            $value = substr($value, 2);
        }

        $value = trim($value, '"');

        if ($value === '' || ! ctype_digit($value)) {
            throw new ConflictException(
                'INVALID_IF_MATCH',
                'If-Match must contain a numeric record version.',
            );
        }

        return (int) $value;
    }
}

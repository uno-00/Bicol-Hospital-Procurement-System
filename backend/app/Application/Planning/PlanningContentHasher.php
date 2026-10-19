<?php

declare(strict_types=1);

namespace App\Application\Planning;

/**
 * SHA-256 over a canonical JSON form (keys sorted at every level), so the
 * same content always produces the same hash. Used to fingerprint a
 * completed ranking order, a locked APP and a DBM package manifest.
 */
final class PlanningContentHasher
{
    /** @param  array<mixed>  $content */
    public function hash(array $content): string
    {
        return hash('sha256', $this->canonicalJson($content));
    }

    /** @param  array<mixed>  $content */
    public function canonicalJson(array $content): string
    {
        return (string) json_encode(
            $this->canonicalize($content),
            JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR,
        );
    }

    private function canonicalize(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }

        if (! array_is_list($value)) {
            ksort($value);
        }

        return array_map(fn (mixed $item): mixed => $this->canonicalize($item), $value);
    }
}

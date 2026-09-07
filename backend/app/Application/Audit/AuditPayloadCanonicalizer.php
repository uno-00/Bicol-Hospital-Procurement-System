<?php

declare(strict_types=1);

namespace App\Application\Audit;

final class AuditPayloadCanonicalizer
{
    /**
     * @param  array<string, mixed>  $payload
     */
    public function canonicalize(array $payload): string
    {
        return json_encode($this->sortKeysRecursively($payload), JSON_THROW_ON_ERROR);
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function sortKeysRecursively(array $payload): array
    {
        ksort($payload);

        foreach ($payload as $key => $value) {
            if (is_array($value)) {
                /** @var array<string, mixed> $value */
                $payload[$key] = $this->sortKeysRecursively($value);
            }
        }

        return $payload;
    }
}

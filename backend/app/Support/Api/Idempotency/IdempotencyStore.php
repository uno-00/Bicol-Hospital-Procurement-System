<?php

declare(strict_types=1);

namespace App\Support\Api\Idempotency;

use App\Models\IdempotencyKey;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

final class IdempotencyStore
{
    public function findReplay(string $scopeHash, string $idempotencyKey): ?IdempotencyKey
    {
        $record = IdempotencyKey::query()
            ->where('scope_hash', $scopeHash)
            ->where('idempotency_key', $idempotencyKey)
            ->where('expires_at', '>', Carbon::now())
            ->first();

        return $record;
    }

    /**
     * @param  array<string, mixed>  $responseBody
     */
    public function store(
        string $scopeHash,
        string $idempotencyKey,
        Request $request,
        int $responseStatus,
        array $responseBody,
        int $ttlHours = 24,
    ): IdempotencyKey {
        return IdempotencyKey::query()->create([
            'scope_hash' => $scopeHash,
            'idempotency_key' => $idempotencyKey,
            'http_method' => $request->method(),
            'http_path' => '/'.$request->path(),
            'response_status' => $responseStatus,
            'response_body' => $responseBody,
            'expires_at' => Carbon::now()->addHours($ttlHours),
        ]);
    }

    public function scopeHash(Request $request, ?string $actorScope = null): string
    {
        $parts = [
            $request->method(),
            '/'.$request->path(),
            $actorScope ?? 'anonymous',
        ];

        return hash('sha256', implode('|', $parts));
    }
}

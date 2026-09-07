<?php

declare(strict_types=1);

namespace App\Application\Audit;

use App\Models\AuditCheckpoint;
use App\Models\AuditEvent;
use Illuminate\Support\Collection;

final class AuditChainVerifier
{
    public function __construct(private readonly AuditPayloadCanonicalizer $canonicalizer) {}

    /**
     * @return array{valid: bool, checked: int, first_invalid_sequence: ?int, message: string}
     */
    public function verify(?int $fromSequence = null, ?int $toSequence = null): array
    {
        $query = AuditEvent::query()->orderBy('sequence');

        if ($fromSequence !== null) {
            $query->where('sequence', '>=', $fromSequence);
        }

        if ($toSequence !== null) {
            $query->where('sequence', '<=', $toSequence);
        }

        /** @var Collection<int, AuditEvent> $events */
        $events = $query->get();

        if ($events->isEmpty()) {
            return [
                'valid' => true,
                'checked' => 0,
                'first_invalid_sequence' => null,
                'message' => 'No audit events to verify.',
            ];
        }

        $expectedPrevious = (string) config('audit.genesis_hash');
        $checked = 0;

        foreach ($events as $event) {
            if ($event->previous_hash !== $expectedPrevious) {
                return [
                    'valid' => false,
                    'checked' => $checked,
                    'first_invalid_sequence' => $event->sequence,
                    'message' => 'Previous hash mismatch at sequence '.$event->sequence.'.',
                ];
            }

            $payload = [
                'id' => $event->id,
                'sequence' => $event->sequence,
                'actor_type' => $event->actor_type,
                'actor_id' => $event->actor_id,
                'action' => $event->action,
                'entity_type' => $event->entity_type,
                'entity_id' => $event->entity_id,
                'office_id' => $event->office_id,
                'old_data' => $event->old_data,
                'new_data' => $event->new_data,
                'reason' => $event->reason,
                'request_id' => $event->request_id,
                'occurred_at' => $event->occurred_at?->toAtomString(),
            ];

            $canonical = $this->canonicalizer->canonicalize($payload);
            $expectedHash = hash('sha256', $expectedPrevious.$canonical);

            if (! hash_equals($expectedHash, $event->event_hash)) {
                return [
                    'valid' => false,
                    'checked' => $checked,
                    'first_invalid_sequence' => $event->sequence,
                    'message' => 'Event hash mismatch at sequence '.$event->sequence.'.',
                ];
            }

            $expectedPrevious = $event->event_hash;
            $checked++;
        }

        return [
            'valid' => true,
            'checked' => $checked,
            'first_invalid_sequence' => null,
            'message' => 'Verified '.$checked.' audit event(s).',
        ];
    }

    /**
     * @return array{checkpoint: AuditCheckpoint, created: bool}
     */
    public function writeCheckpoint(?string $note = null): array
    {
        $latest = AuditEvent::query()->orderByDesc('sequence')->first();

        if ($latest === null) {
            throw new \RuntimeException('Cannot write checkpoint without audit events.');
        }

        $existing = AuditCheckpoint::query()
            ->where('sequence_end', $latest->sequence)
            ->first();

        if ($existing !== null) {
            if (! hash_equals($existing->event_hash, $latest->event_hash)) {
                throw new \RuntimeException(
                    'Checkpoint conflict at sequence '.$latest->sequence.': stored hash does not match the latest audit event.',
                );
            }

            return ['checkpoint' => $existing, 'created' => false];
        }

        $checkpoint = AuditCheckpoint::query()->create([
            'sequence_end' => $latest->sequence,
            'event_hash' => $latest->event_hash,
            'note' => $note,
        ]);

        return ['checkpoint' => $checkpoint, 'created' => true];
    }
}

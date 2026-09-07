<?php

declare(strict_types=1);

namespace App\Application\Audit;

use App\Domain\Audit\AuditRecord;
use App\Models\AuditEvent;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

final class AuditEventRecorder
{
    public function __construct(
        private readonly AuditPayloadCanonicalizer $canonicalizer,
        private readonly Clock $clock,
    ) {}

    public function record(AuditRecord $record): AuditEvent
    {
        $connection = config('audit.connection');

        return DB::connection($connection)->transaction(function () use ($record): AuditEvent {
            $previous = AuditEvent::query()
                ->orderByDesc('sequence')
                ->lockForUpdate()
                ->first();

            $sequence = ($previous?->sequence ?? 0) + 1;
            $previousHash = $previous?->event_hash ?? (string) config('audit.genesis_hash');
            $eventId = Ulid::generate();
            $occurredAt = $this->clock->now();

            $payload = [
                'id' => $eventId->toString(),
                'sequence' => $sequence,
                'actor_type' => $record->actorType,
                'actor_id' => $record->actorId,
                'action' => $record->action,
                'entity_type' => $record->entityType,
                'entity_id' => $record->entityId,
                'office_id' => $record->officeId,
                'old_data' => $record->oldData,
                'new_data' => $record->newData,
                'reason' => $record->reason,
                'request_id' => $record->requestId,
                'occurred_at' => $occurredAt->format(DATE_ATOM),
            ];

            $canonical = $this->canonicalizer->canonicalize($payload);
            $eventHash = hash('sha256', $previousHash.$canonical);

            $event = new AuditEvent([
                'id' => $eventId->toString(),
                'sequence' => $sequence,
                'actor_type' => $record->actorType,
                'actor_id' => $record->actorId,
                'action' => $record->action,
                'entity_type' => $record->entityType,
                'entity_id' => $record->entityId,
                'office_id' => $record->officeId,
                'old_data' => $record->oldData,
                'new_data' => $record->newData,
                'reason' => $record->reason,
                'request_id' => $record->requestId,
                'previous_hash' => $previousHash,
                'event_hash' => $eventHash,
                'occurred_at' => $occurredAt,
            ]);

            $event->save();

            return $event;
        });
    }
}

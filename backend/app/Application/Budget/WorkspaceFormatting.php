<?php

declare(strict_types=1);

namespace App\Application\Budget;

use App\Models\AuditEvent;
use App\Models\DocumentArtifact;
use App\Models\Office;
use App\Models\PlanningAttachment;
use App\Models\User;
use DateTimeInterface;
use Illuminate\Support\Carbon;

/**
 * Shared formatting for the workspace read models: offices by code, people
 * by email, history from the audit trail and attached documents.
 */
final class WorkspaceFormatting
{
    /** @var array<int, string>|null */
    private ?array $officeCodes = null;

    /** @var array<int, array{email: string, name: string}>|null */
    private ?array $users = null;

    public function officeCode(int|string|null $officeId): ?string
    {
        $this->officeCodes ??= Office::query()->pluck('code', 'id')->all();

        return $officeId === null ? null : ($this->officeCodes[(int) $officeId] ?? null);
    }

    public function email(int|string|null $userId): ?string
    {
        return $userId === null ? null : ($this->users()[(int) $userId]['email'] ?? null);
    }

    public function name(int|string|null $userId): ?string
    {
        return $userId === null ? null : ($this->users()[(int) $userId]['name'] ?? null);
    }

    public function iso(DateTimeInterface|string|null $value): ?string
    {
        if (is_string($value)) {
            $value = Carbon::parse($value);
        }

        return $value?->format(DateTimeInterface::ATOM);
    }

    /** @return list<array<string, mixed>> */
    public function history(string $entityType, string $entityId): array
    {
        return AuditEvent::query()
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->orderBy('sequence')
            ->get()
            ->map(function (AuditEvent $event): array {
                $transition = $event->action === 'workflow.transition.executed';
                $code = $transition ? (string) ($event->new_data['transition'] ?? '') : $event->action;
                $internal = $event->actor_type === 'internal_user';

                return [
                    'id' => (string) $event->id,
                    'at' => $this->iso($event->occurred_at ?? $event->created_at) ?? '',
                    'actorId' => $internal ? ($this->email($event->actor_id) ?? '') : '',
                    'actorName' => $internal ? ($this->name($event->actor_id) ?? 'System') : ($event->actor_type === 'supplier' ? 'Supplier' : 'System'),
                    'action' => $transition ? ucfirst(str_replace('_', ' ', (string) ($event->new_data['state'] ?? $code))) : ucfirst(str_replace(['budget.', 'planning.', 'procurement.', 'bidding.', '_', '.'], ['', '', '', '', ' ', ' '], $event->action)),
                    'actionCode' => $code,
                    'fromStatus' => $transition ? ($event->old_data['state'] ?? null) : null,
                    'toStatus' => $transition ? ($event->new_data['state'] ?? null) : null,
                    'reason' => $event->reason,
                ];
            })
            ->all();
    }

    /** @return list<array<string, mixed>> */
    public function documents(string $ownerType, string $ownerId): array
    {
        return PlanningAttachment::query()
            ->where('owner_type', $ownerType)
            ->where('owner_id', $ownerId)
            ->orderBy('created_at')
            ->get()
            ->map(function (PlanningAttachment $attachment): array {
                $version = DocumentArtifact::query()->with('latestVersion')->find($attachment->document_artifact_id)?->latestVersion;
                $name = (string) ($version?->original_filename ?? $attachment->kind);
                $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
                $status = $version?->status?->value;

                return [
                    'id' => $attachment->id,
                    'name' => $name,
                    'kind' => $attachment->kind,
                    'fileType' => in_array($extension, ['pdf', 'docx', 'xlsx', 'jpg', 'png'], true) ? $extension : 'pdf',
                    'sizeKb' => max(1, (int) round(((int) ($version?->size_bytes ?? 0)) / 1024)),
                    'version' => (int) ($version?->version_number ?? 1),
                    'status' => match ($status) {
                        'pending_approval', 'pending_scan' => 'pending_review',
                        'approved', 'superseded', 'quarantined', 'rejected' => $status,
                        default => 'draft',
                    },
                    'uploadedAt' => $this->iso($version?->created_at) ?? '',
                    'uploadedBy' => $this->name($version?->created_by) ?? '',
                    'sha256' => $version?->file_hash,
                    'reviewBy' => $attachment->review_by,
                ];
            })
            ->all();
    }

    /** @return array<int, array{email: string, name: string}> */
    private function users(): array
    {
        return $this->users ??= User::query()->get(['id', 'email', 'name'])
            ->mapWithKeys(static fn (User $user): array => [$user->id => ['email' => $user->email, 'name' => $user->name]])
            ->all();
    }
}

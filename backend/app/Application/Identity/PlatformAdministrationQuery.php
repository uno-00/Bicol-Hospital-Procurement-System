<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Application\Audit\AuditScopeFilter;
use App\Models\AuditEvent;
use App\Models\CalendarEntry;
use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use App\Models\Module;
use App\Models\NotificationDelivery;
use App\Models\ReferenceList;
use App\Models\ReferenceListItem;
use App\Models\User;
use App\Models\WorkingCalendar;
use DateTimeInterface;

/**
 * What the Administration screens show besides the accounts: legal policies with every version and
 * rule, reference lists with every item (ended ones included), the holidays of the working calendar,
 * module switches, the notification delivery log and the latest audit events. Each part is filled
 * only when the viewer holds the permission that reads it; otherwise it is null.
 */
final class PlatformAdministrationQuery
{
    public function __construct(
        private readonly PermissionResolver $permissions,
        private readonly AuditScopeFilter $auditScope,
    ) {}

    /** @return array<string, mixed> */
    public function workspace(User $viewer): array
    {
        $can = fn (string $permission): bool => $this->permissions->hasPermission($viewer, $permission);
        $names = User::query()->pluck('name', 'id');
        $emails = User::query()->pluck('email', 'id');

        return [
            'policies' => $can('policy.policy.view') ? LegalPolicy::query()->orderBy('code')->get()->map(fn (LegalPolicy $policy): array => [
                'code' => $policy->code,
                'title' => $policy->title,
                'status' => $policy->status,
                'versions' => LegalPolicyVersion::query()->where('legal_policy_id', $policy->id)->orderByDesc('version_number')->with('rules')->get()->map(fn (LegalPolicyVersion $version): array => [
                    'id' => (string) $version->id,
                    'version' => (int) $version->version_number,
                    'status' => $version->status->value,
                    'legalSource' => (string) $version->legal_source,
                    'sectionReference' => $version->section_reference,
                    'effectiveFrom' => $version->effective_from?->format('Y-m-d'),
                    'effectiveTo' => $version->effective_to?->format('Y-m-d'),
                    'activatedBy' => $emails[$version->activated_by] ?? null,
                    'activatedByName' => $names[$version->activated_by] ?? null,
                    'activatedAt' => self::iso($version->activated_at),
                    'rules' => $version->rules->map(static fn ($rule): array => ['parameter' => $rule->parameter, 'value' => $rule->value])->values()->all(),
                ])->all(),
            ])->all() : null,
            'referenceLists' => $can('policy.reference.manage') ? ReferenceList::query()->orderBy('code')->get()->map(fn (ReferenceList $list): array => [
                'code' => $list->code,
                'name' => $list->name,
                'items' => ReferenceListItem::query()->where('reference_list_id', $list->id)->orderBy('code')->orderBy('effective_from')->get()->map(static fn (ReferenceListItem $item): array => [
                    'code' => $item->code,
                    'label' => $item->label,
                    'effectiveFrom' => $item->effective_from?->format('Y-m-d'),
                    'effectiveTo' => $item->effective_to?->format('Y-m-d'),
                    'legalSource' => $item->metadata['legal_source'] ?? null,
                ])->all(),
            ])->all() : null,
            'holidays' => $can('policy.calendar.manage') ? CalendarEntry::query()
                ->where('working_calendar_id', WorkingCalendar::query()->where('code', 'brhmc.default')->value('id'))
                ->where('entry_type', 'holiday')->orderBy('entry_date')->get()->map(static fn (CalendarEntry $entry): array => [
                    'id' => (string) $entry->id,
                    'date' => $entry->entry_date?->format('Y-m-d'),
                    'name' => $entry->name,
                    'effectiveTo' => $entry->effective_to?->format('Y-m-d'),
                    'createdAt' => self::iso($entry->created_at),
                ])->all() : null,
            'modules' => $can('admin.module.view') ? Module::query()->orderBy('code')->get()->map(static fn (Module $module): array => [
                'code' => $module->code,
                'name' => $module->name,
                'enabled' => (bool) $module->is_enabled,
                'updatedAt' => self::iso($module->updated_at),
            ])->all() : null,
            'deliveries' => $can('notification.delivery.view') ? NotificationDelivery::query()->with('notification')->orderByDesc('id')->limit(200)->get()->map(fn (NotificationDelivery $delivery): array => [
                'id' => (string) $delivery->id,
                'channel' => $delivery->channel,
                'status' => $delivery->status,
                'attemptedAt' => self::iso($delivery->attempted_at),
                'createdAt' => self::iso($delivery->created_at),
                'error' => $delivery->error_message,
                'providerReference' => $delivery->provider_reference,
                'eventType' => $delivery->notification?->event_type,
                'subject' => $delivery->notification?->title,
                'recipient' => $delivery->notification?->recipient_type === 'internal_user' ? ($emails[$delivery->notification->recipient_id] ?? null) : null,
                'recipientName' => $delivery->notification?->recipient_type === 'internal_user' ? ($names[$delivery->notification->recipient_id] ?? null) : null,
            ])->all() : null,
            'auditEvents' => $can('audit.trail.view') ? $this->auditEvents($viewer, $names, $emails) : null,
        ];
    }

    /**
     * @param  \Illuminate\Support\Collection<int, string>  $names
     * @param  \Illuminate\Support\Collection<int, string>  $emails
     * @return list<array<string, mixed>>
     */
    private function auditEvents(User $viewer, $names, $emails): array
    {
        $query = AuditEvent::query();
        $this->auditScope->apply($query, $viewer);

        return $query->orderByDesc('sequence')->limit(300)->get()->map(static fn (AuditEvent $event): array => [
            'id' => (string) $event->id,
            'at' => self::iso($event->occurred_at),
            'actorId' => $event->actor_type === 'internal_user' ? ($emails[(int) $event->actor_id] ?? (string) $event->actor_id) : (string) ($event->actor_type.':'.$event->actor_id),
            'actorName' => $event->actor_type === 'internal_user' ? ($names[(int) $event->actor_id] ?? 'Staff') : ($event->actor_type === 'supplier' ? 'Supplier' : 'System'),
            'action' => $event->action,
            'entityType' => $event->entity_type,
            'entityId' => (string) $event->entity_id,
            'reason' => $event->reason,
        ])->all();
    }

    private static function iso(?DateTimeInterface $at): ?string
    {
        return $at?->format(DATE_ATOM);
    }
}

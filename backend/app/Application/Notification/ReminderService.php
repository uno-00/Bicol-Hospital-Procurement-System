<?php

declare(strict_types=1);

namespace App\Application\Notification;

use App\Models\ContractMilestone;
use App\Models\Contract;
use App\Models\DeadlineReminderRule;
use App\Models\MycaRequest;
use App\Models\ProcurementActivity;
use App\Models\ProcurementCalendarEvent;
use App\Models\ReminderFiring;
use App\Models\Supplier;
use App\Models\SupplierDocument;
use App\Models\SupplierNotice;
use App\Support\Clock;
use App\Support\Ulid;
use Carbon\CarbonImmutable;

/**
 * FR-NOT-004 and FR-NOT-005. Sends reminders before dates that matter, at the
 * offsets of the enabled reminder rule for each source (`deadline_reminder_rules`
 * keyed by entity_type), to the role responsible within the record's office
 * scope. Each reminder is sent once per date, offset and recipient. Suppliers
 * get their own document-expiry notice in the portal. Offsets are operational
 * settings, not legal values; BRHMC can change or disable them.
 */
final class ReminderService
{
    /** source => recipient role */
    public const SOURCES = [
        'calendar_event' => 'bac_secretariat',
        'supplier_document' => 'bac_secretariat',
        'myca_validity' => 'budget_officer',
        'contract_milestone' => 'procurement_officer',
    ];

    public function __construct(
        private readonly NotificationDispatcher $notifications,
        private readonly NotificationRecipientResolver $recipients,
        private readonly Clock $clock,
    ) {}

    public function dispatchDue(?CarbonImmutable $asOf = null): int
    {
        $today = ($asOf ?? CarbonImmutable::instance($this->clock->now()))->setTimezone('Asia/Manila')->startOfDay();
        $count = 0;

        foreach (DeadlineReminderRule::query()->with('template')->where('enabled', true)->whereIn('entity_type', array_keys(self::SOURCES))->get() as $rule) {
            foreach ($rule->offset_days as $offset) {
                $target = $today->addDays((int) $offset)->toDateString();

                foreach ($this->dueOn($rule->entity_type, $target) as $item) {
                    $count += $this->send($rule, (int) $offset, $item, $target);
                }
            }
        }

        return $count;
    }

    /** @return list<array{id: string, title: string, office_id: ?int, path: string, supplier_id?: int}> */
    private function dueOn(string $source, string $date): array
    {
        return match ($source) {
            'calendar_event' => ProcurementCalendarEvent::query()->where('status', 'scheduled')->get()
                ->filter(static fn (ProcurementCalendarEvent $e): bool => CarbonImmutable::parse($e->planned_at)->setTimezone('Asia/Manila')->toDateString() === $date)
                ->map(function (ProcurementCalendarEvent $e): array {
                    $activity = ProcurementActivity::query()->find($e->procurement_activity_id);

                    return ['id' => $e->id, 'title' => $e->label.' — '.($activity?->business_number ?? ''), 'office_id' => $activity?->office_id, 'path' => '/procurement/activities/'.$e->procurement_activity_id];
                })->values()->all(),
            'supplier_document' => SupplierDocument::query()->whereDate('valid_until', $date)
                ->whereNotIn('id', SupplierDocument::query()->whereNotNull('supersedes_id')->select('supersedes_id'))->get()
                ->map(fn (SupplierDocument $d): array => ['id' => $d->id, 'title' => $d->document_type.' of '.Supplier::query()->whereKey($d->supplier_id)->value('legal_name').' expires', 'office_id' => null, 'path' => '/suppliers/'.$d->supplier_id, 'supplier_id' => (int) $d->supplier_id])->all(),
            'myca_validity' => MycaRequest::query()->whereDate('valid_to', $date)->whereHas('workflowInstance', static fn ($q) => $q->where('current_state', 'issued_recorded'))->get()
                ->map(fn (MycaRequest $m): array => ['id' => $m->id, 'title' => $m->business_number.' validity ends', 'office_id' => (int) $m->office_id, 'path' => '/myca?id='.$m->id])->all(),
            'contract_milestone' => ContractMilestone::query()->whereDate('due_on', $date)->whereIn('status', ['pending', 'delivered'])->get()
                ->map(function (ContractMilestone $m): array {
                    $contract = Contract::query()->find($m->contract_id);
                    $office = $contract === null ? null : ProcurementActivity::query()->whereKey($contract->procurement_activity_id)->value('office_id');

                    return ['id' => $m->id, 'title' => $m->title.' — '.($contract?->business_number ?? ''), 'office_id' => $office === null ? null : (int) $office, 'path' => '/contracts/'.$m->contract_id];
                })->values()->all(),
            default => [],
        };
    }

    /** @param  array{id: string, title: string, office_id: ?int, path: string, supplier_id?: int}  $item */
    private function send(DeadlineReminderRule $rule, int $offset, array $item, string $dueDate): int
    {
        $sent = 0;
        $variables = ['title' => $item['title'], 'due_at' => $dueDate, 'offset_days' => (string) $offset];

        foreach ($this->recipients->resolve('role:'.self::SOURCES[$rule->entity_type], $item['office_id']) as $user) {
            if (! $this->claim($rule->entity_type, $item['id'], $dueDate, $offset, 'user:'.$user->id)) {
                continue;
            }

            $this->notifications->dispatchDirect(
                template: $rule->template, channels: ['in_app'], recipient: $user, eventType: $rule->event_type, variables: $variables,
                entityType: $rule->entity_type, entityId: $item['id'], officeId: $item['office_id'], actionPath: $item['path'],
            );
            $sent++;
        }

        if (isset($item['supplier_id']) && $this->claim($rule->entity_type, $item['id'], $dueDate, $offset, 'supplier:'.$item['supplier_id'])) {
            SupplierNotice::query()->create([
                'id' => Ulid::generate()->toString(), 'supplier_id' => $item['supplier_id'], 'kind' => 'document_expiry',
                'title' => 'A document is about to expire', 'body' => $item['title'].' on '.$dueDate.'. Upload a current document to keep bidding.',
                'entity_type' => 'supplier_document', 'entity_id' => $item['id'],
            ]);
            $sent++;
        }

        return $sent;
    }

    /** True the first time; the unique key makes a second run send nothing. */
    private function claim(string $source, string $entityId, string $dueDate, int $offset, string $recipient): bool
    {
        $attributes = ['source' => $source, 'entity_id' => $entityId, 'due_key' => $dueDate, 'offset_days' => $offset, 'recipient' => $recipient];

        if (ReminderFiring::query()->where($attributes)->exists()) {
            return false;
        }

        ReminderFiring::query()->create([...$attributes, 'fired_at' => $this->clock->now()]);

        return true;
    }
}

<?php

declare(strict_types=1);

namespace App\Application\Notification;

use App\Jobs\SendEmailNotificationJob;
use App\Models\NotificationDelivery;
use App\Models\NotificationEventMapping;
use App\Models\NotificationRecord;
use App\Models\NotificationTemplate;
use App\Models\User;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

final class NotificationDispatcher
{
    public function __construct(
        private readonly NotificationRecipientResolver $recipientResolver,
        private readonly NotificationTemplateRenderer $renderer,
        private readonly Clock $clock,
    ) {}

    public function dispatchEvent(
        string $eventType,
        array $variables,
        ?string $entityType = null,
        ?string $entityId = null,
        ?int $officeId = null,
        ?string $actionPath = null,
    ): void {
        $callback = fn (): mixed => $this->dispatchNow(
            $eventType,
            $variables,
            $entityType,
            $entityId,
            $officeId,
            $actionPath,
        );

        if (DB::transactionLevel() > 0 && ! app()->environment('testing')) {
            DB::afterCommit($callback);

            return;
        }

        $callback();
    }

    /** @param  array<string, string>  $variables */
    public function dispatchNow(
        string $eventType,
        array $variables,
        ?string $entityType = null,
        ?string $entityId = null,
        ?int $officeId = null,
        ?string $actionPath = null,
    ): void {
        $mapping = NotificationEventMapping::query()
            ->with('template')
            ->where('event_type', $eventType)
            ->where('enabled', true)
            ->first();

        if ($mapping === null) {
            return;
        }

        $recipients = $this->recipientResolver->resolve($mapping->recipient_rule, $officeId);

        foreach ($recipients as $recipient) {
            $this->createForRecipient(
                mapping: $mapping,
                recipient: $recipient,
                variables: $variables,
                entityType: $entityType,
                entityId: $entityId,
                officeId: $officeId,
                actionPath: $actionPath,
            );
        }
    }

    public function dispatchPayload(NotificationPayload $payload): void
    {
        $this->dispatchEvent(
            eventType: $payload->eventType,
            variables: $payload->variables,
            entityType: $payload->entityType,
            entityId: $payload->entityId,
            officeId: $payload->officeId,
            actionPath: $payload->actionPath,
        );
    }

    /** @param  list<string>  $channels */
    /** @param  array<string, string>  $variables */
    public function dispatchDirect(
        NotificationTemplate $template,
        array $channels,
        User $recipient,
        string $eventType,
        array $variables,
        ?string $entityType = null,
        ?string $entityId = null,
        ?int $officeId = null,
        ?string $actionPath = null,
    ): NotificationRecord {
        $mapping = new NotificationEventMapping([
            'event_type' => $eventType,
            'channels' => $channels,
            'recipient_rule' => 'user:'.$recipient->id,
        ]);
        $mapping->setRelation('template', $template);

        $this->createForRecipient(
            mapping: $mapping,
            recipient: $recipient,
            variables: $variables,
            entityType: $entityType,
            entityId: $entityId,
            officeId: $officeId,
            actionPath: $actionPath,
        );

        return NotificationRecord::query()
            ->where('recipient_id', $recipient->id)
            ->where('event_type', $eventType)
            ->orderByDesc('created_at')
            ->firstOrFail();
    }

    /** @param  array<string, string>  $variables */
    private function createForRecipient(
        NotificationEventMapping $mapping,
        User $recipient,
        array $variables,
        ?string $entityType,
        ?string $entityId,
        ?int $officeId,
        ?string $actionPath,
    ): void {
        $template = $mapping->template;
        $title = $this->renderer->render($template->subject_template, $variables);
        $body = $this->renderer->render($template->body_template, $variables);
        $notificationId = Ulid::generate();

        $notification = NotificationRecord::query()->create([
            'id' => $notificationId->toString(),
            'event_type' => $mapping->event_type,
            'recipient_type' => 'internal_user',
            'recipient_id' => $recipient->id,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'office_id' => $officeId,
            'title' => $title,
            'body' => $body,
            'action_path' => $actionPath,
            'status' => 'unread',
            'created_at' => $this->clock->now(),
        ]);

        foreach ($mapping->channels as $channel) {
            if ($channel === 'in_app') {
                NotificationDelivery::query()->create([
                    'notification_id' => $notification->id,
                    'channel' => 'in_app',
                    'status' => 'delivered',
                    'attempted_at' => $this->clock->now(),
                    'created_at' => $this->clock->now(),
                ]);

                continue;
            }

            if ($channel === 'email') {
                $delivery = NotificationDelivery::query()->create([
                    'notification_id' => $notification->id,
                    'channel' => 'email',
                    'status' => 'queued',
                    'created_at' => $this->clock->now(),
                ]);

                SendEmailNotificationJob::dispatch(
                    deliveryId: $delivery->id,
                    recipientEmail: $recipient->email,
                    subject: $title,
                    body: $body,
                );
            }
        }
    }
}

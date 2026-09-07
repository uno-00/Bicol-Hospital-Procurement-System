<?php

declare(strict_types=1);

namespace App\Application\Notification;

final readonly class NotificationPayload
{
    /** @param  array<string, string>  $variables */
    public function __construct(
        public string $eventType,
        public string $recipientType,
        public int $recipientId,
        public ?string $entityType,
        public ?string $entityId,
        public ?int $officeId,
        public array $variables,
        public ?string $actionPath = null,
    ) {}
}

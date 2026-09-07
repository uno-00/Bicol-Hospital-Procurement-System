<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\NotificationDelivery;
use App\Support\Clock;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Mail;

final class SendEmailNotificationJob implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public int $deliveryId,
        public string $recipientEmail,
        public string $subject,
        public string $body,
    ) {}

    public function handle(Clock $clock): void
    {
        $delivery = NotificationDelivery::query()->find($this->deliveryId);

        if ($delivery === null) {
            return;
        }

        try {
            Mail::raw($this->body, function ($message): void {
                $message->to($this->recipientEmail)
                    ->subject($this->subject);
            });

            $delivery->status = 'sent';
            $delivery->attempted_at = $clock->now();
            $delivery->provider_reference = 'mail:'.md5($this->recipientEmail.$this->subject);
            $delivery->save();
        } catch (\Throwable $exception) {
            $delivery->status = 'failed';
            $delivery->attempted_at = $clock->now();
            $delivery->error_message = $exception->getMessage();
            $delivery->save();

            throw $exception;
        }
    }
}

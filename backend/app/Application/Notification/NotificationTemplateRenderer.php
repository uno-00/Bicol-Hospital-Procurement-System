<?php

declare(strict_types=1);

namespace App\Application\Notification;

final class NotificationTemplateRenderer
{
    /** @param  array<string, string>  $variables */
    public function render(string $template, array $variables): string
    {
        $rendered = $template;

        foreach ($variables as $key => $value) {
            $rendered = str_replace('{{'.$key.'}}', $value, $rendered);
        }

        return $rendered;
    }
}

<?php

declare(strict_types=1);

return [
    'headers' => [
        'enabled' => env('SECURITY_HEADERS_ENABLED', true),

        'x_content_type_options' => 'nosniff',
        'x_frame_options' => 'DENY',
        'referrer_policy' => 'strict-origin-when-cross-origin',
        'permissions_policy' => 'camera=(), microphone=(), geolocation=()',

        // JSON API baseline; frontend CSP is configured separately at the Next.js layer.
        'content_security_policy' => env(
            'SECURITY_CSP',
            "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
        ),

        'strict_transport_security' => env('SECURITY_HSTS', 'max-age=31536000; includeSubDomains'),
        'hsts_enabled' => env('SECURITY_HSTS_ENABLED', false),
    ],

    'rate_limits' => [
        'auth' => [
            'max_attempts' => (int) env('RATE_LIMIT_AUTH', 5),
            'decay_minutes' => 1,
        ],
        'sensitive' => [
            'max_attempts' => (int) env('RATE_LIMIT_SENSITIVE', 10),
            'decay_minutes' => 1,
        ],
        'api' => [
            'max_attempts' => (int) env('RATE_LIMIT_API', 120),
            'decay_minutes' => 1,
        ],
    ],

    /*
     * Step-up re-authentication (ADR-013). The final mechanism is not decided.
     * "password_reconfirm" re-checks the password for a short window and is
     * refused in production; leave "none" there until BRHMC decides.
     */
    'step_up' => [
        'provider' => env('STEP_UP_PROVIDER', 'none'),
        'ttl_seconds' => (int) env('STEP_UP_TTL_SECONDS', 300),
    ],
];

<?php

return [

    'defaults' => [
        'guard' => env('AUTH_GUARD', 'internal'),
        'passwords' => env('AUTH_PASSWORD_BROKER', 'internal_users'),
    ],

    'guards' => [
        'internal' => [
            'driver' => 'session',
            'provider' => 'internal_users',
        ],
        'supplier' => [
            'driver' => 'session',
            'provider' => 'supplier_accounts',
        ],
        'web' => [
            'driver' => 'session',
            'provider' => 'internal_users',
        ],
    ],

    'providers' => [
        'internal_users' => [
            'driver' => 'eloquent',
            'model' => env('AUTH_MODEL', App\Models\User::class),
        ],
        'supplier_accounts' => [
            'driver' => 'eloquent',
            'model' => App\Models\SupplierAccount::class,
        ],
    ],

    'passwords' => [
        'internal_users' => [
            'provider' => 'internal_users',
            'table' => env('AUTH_PASSWORD_RESET_TOKEN_TABLE', 'password_reset_tokens'),
            'expire' => 60,
            'throttle' => 60,
        ],
    ],

    'password_timeout' => env('AUTH_PASSWORD_TIMEOUT', 10800),

];

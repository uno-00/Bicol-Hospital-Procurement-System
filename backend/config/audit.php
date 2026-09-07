<?php

declare(strict_types=1);

return [
    'connection' => env('AUDIT_DB_CONNECTION', 'audit'),

    'genesis_hash' => str_repeat('0', 64),
];

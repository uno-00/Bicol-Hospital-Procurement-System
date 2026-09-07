<?php

declare(strict_types=1);

return [
    'disk' => env('DOCUMENTS_DISK', 'documents'),

    'quarantine_disk' => env('DOCUMENTS_QUARANTINE_DISK', 'documents_quarantine'),

    'max_size_bytes' => (int) env('DOCUMENTS_MAX_SIZE_BYTES', 10 * 1024 * 1024),

    'allowed_extensions' => ['pdf', 'png', 'jpg', 'jpeg', 'doc', 'docx', 'xls', 'xlsx'],

    'scanner' => env('DOCUMENTS_SCANNER', 'null'),

    'clamscan_binary' => env('CLAMSCAN_BINARY', 'clamscan'),
];

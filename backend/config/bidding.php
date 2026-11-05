<?php

declare(strict_types=1);

return [
    /*
     * Who holds the sealed-bid key. "undecided" refuses every bid. "local_test" is for development and
     * tests only and is refused in production. "dedicated_key" is for live use: a key of its own
     * (BID_SEALING_KEY, made with php artisan bpms:sealing-key) kept by IT apart from the database.
     */
    'key_custody' => env('BID_KEY_CUSTODY', 'undecided'),

    'sealing_key' => env('BID_SEALING_KEY', ''),

    // Sealed bid files live apart from the ordinary document store.
    'sealed_disk' => env('BID_SEALED_DISK', 'sealed_bids'),

    'max_file_bytes' => (int) env('BID_MAX_FILE_BYTES', 20 * 1024 * 1024),

    /*
     * The IRR periods of the Calendar of Activities (posting, pre-bid conference, maximum bid period,
     * working days). "enforce" blocks posting until they are met. "warn" only shows them, for a local
     * test computer where a whole procurement is run in an afternoon; refused outside local and testing.
     */
    'irr_deadlines' => env('BPMS_IRR_DEADLINES', 'enforce'),
];

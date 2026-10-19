<?php

declare(strict_types=1);

return [
    /*
     * Who holds the sealed-bid key is open item 3 in the decision register.
     * "undecided" refuses every bid. "local_test" is for development and
     * tests only and is refused in production.
     */
    'key_custody' => env('BID_KEY_CUSTODY', 'undecided'),

    // Sealed bid files live apart from the ordinary document store.
    'sealed_disk' => env('BID_SEALED_DISK', 'sealed_bids'),

    'max_file_bytes' => (int) env('BID_MAX_FILE_BYTES', 20 * 1024 * 1024),
];

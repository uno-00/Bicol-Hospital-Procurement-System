<?php

declare(strict_types=1);

return [
    // A supplier submits its registration for review only after verifying its email.
    'require_verified_email' => (bool) env('SUPPLIER_REQUIRE_VERIFIED_EMAIL', true),
];

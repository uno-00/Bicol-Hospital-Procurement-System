<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum DbmPackageStatus: string
{
    case Prepared = 'prepared';

    /** A person typed in the reference DBM issued. No integration confirmed it. */
    case ExternalSubmissionRecorded = 'external_submission_recorded';
}

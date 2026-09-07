<?php

declare(strict_types=1);

namespace App\Domain\Document;

enum DocumentVersionStatus: string
{
    case PendingScan = 'pending_scan';
    case Quarantined = 'quarantined';
    case Draft = 'draft';
    case PendingApproval = 'pending_approval';
    case Approved = 'approved';
    case Superseded = 'superseded';
    case Rejected = 'rejected';
}

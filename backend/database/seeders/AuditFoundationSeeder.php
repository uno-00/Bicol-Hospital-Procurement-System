<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use Illuminate\Database\Seeder;

final class AuditFoundationSeeder extends Seeder
{
    public function run(): void
    {
        if (\App\Models\AuditEvent::query()->exists()) {
            return;
        }

        app(AuditEventRecorder::class)->record(new AuditRecord(
            actorType: 'system',
            actorId: null,
            action: 'platform.foundation.seeded',
            entityType: 'platform',
            entityId: 'foundation',
            newData: [
                'message' => 'Local foundation seed completed.',
            ],
        ));
    }
}

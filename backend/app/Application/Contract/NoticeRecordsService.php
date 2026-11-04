<?php

declare(strict_types=1);

namespace App\Application\Contract;

use App\Application\Identity\AuthorizationPipeline;
use App\Application\Procurement\ProcurementRecords;
use App\Models\Award;
use App\Models\Contract;
use App\Models\ProcurementActivity;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Exceptions\ForbiddenApiException;
use App\Support\Clock;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * What staff record after the system issues a notice: the supplier's receipt of the Notice of
 * Award or the Notice to Proceed (the signed conforme), and the PhilGEPS reference obtained after
 * posting. Each is recorded once from evidence, with the person and time, and audited. BPMS never
 * sends a notice or posts to PhilGEPS itself (AGENTS.md rule 13).
 */
final class NoticeRecordsService
{
    /** Who may record each fact, as on the screens. */
    private const NOA_RECEIPT = ['award.resolution.record', 'award.noa.issue'];

    private const AWARD_POSTING = ['award.resolution.record'];

    private const NTP_RECEIPT = ['contract.milestone.manage', 'contract.version.manage'];

    private const CONTRACT_POSTING = ['award.resolution.record', 'contract.version.manage'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementRecords $records,
        private readonly Clock $clock,
    ) {}

    public function recordNoaReceipt(Award $award, string $receivedBy, string $receivedOn, User $actor, ?string $requestId): Award
    {
        $this->authorizeAny($actor, self::NOA_RECEIPT, $this->officeOf($award->procurement_activity_id));

        if ($award->noa_issued_at === null) {
            throw new BusinessValidationException('NOTICE_NOT_ISSUED', 'The Notice of Award has not been issued.', ['award' => ['Issue the Notice of Award first.']]);
        }

        return $this->receipt($award, 'noa', $award->noa_issued_at->format('Y-m-d'), $receivedBy, $receivedOn, $actor, $requestId);
    }

    public function recordNtpReceipt(Contract $contract, string $receivedBy, string $receivedOn, User $actor, ?string $requestId): Contract
    {
        $this->authorizeAny($actor, self::NTP_RECEIPT, $this->officeOf($contract->procurement_activity_id));

        if ($contract->ntp_issued_at === null) {
            throw new BusinessValidationException('NOTICE_NOT_ISSUED', 'The Notice to Proceed has not been issued.', ['contract' => ['Issue the Notice to Proceed first.']]);
        }

        return $this->receipt($contract, 'ntp', $contract->ntp_issued_at->format('Y-m-d'), $receivedBy, $receivedOn, $actor, $requestId);
    }

    public function recordAwardPosting(Award $award, string $reference, User $actor, ?string $requestId): Award
    {
        $this->authorizeAny($actor, self::AWARD_POSTING, $this->officeOf($award->procurement_activity_id));

        if ($award->noa_issued_at === null) {
            throw new BusinessValidationException('NOTICE_NOT_ISSUED', 'The Notice of Award has not been issued.', ['award' => ['Issue the Notice of Award first.']]);
        }

        return $this->posting($award, 'award', $reference, $actor, $requestId);
    }

    public function recordContractPosting(Contract $contract, string $reference, User $actor, ?string $requestId): Contract
    {
        $this->authorizeAny($actor, self::CONTRACT_POSTING, $this->officeOf($contract->procurement_activity_id));

        return $this->posting($contract, 'contract', $reference, $actor, $requestId);
    }

    /**
     * @template T of Award|Contract
     *
     * @param  T  $record
     * @return T
     */
    private function receipt(Award|Contract $record, string $notice, string $issuedOn, string $receivedBy, string $receivedOn, User $actor, ?string $requestId): Award|Contract
    {
        $label = $notice === 'noa' ? 'Notice of Award' : 'Notice to Proceed';

        if (mb_strlen(trim($receivedBy)) < 5) {
            throw new BusinessValidationException('RECEIVED_BY_REQUIRED', 'Enter the name and position of the person who signed the conforme.', ['received_by' => ['At least 5 characters.']]);
        }

        if ($receivedOn < $issuedOn || $receivedOn > $this->clock->now()->format('Y-m-d')) {
            throw new BusinessValidationException('RECEIVED_ON_INVALID', "The date received is on or after the {$label} date and not in the future.", ['received_on' => ["Between {$issuedOn} and today."]]);
        }

        return DB::transaction(function () use ($record, $notice, $label, $receivedBy, $receivedOn, $actor, $requestId): Award|Contract {
            $locked = $record::query()->whereKey($record->getKey())->lockForUpdate()->firstOrFail();

            if ($locked->{"{$notice}_received_on"} !== null) {
                throw new BusinessValidationException('RECEIPT_ALREADY_RECORDED', "The supplier's receipt of the {$label} is already recorded.", ['received_on' => ['Recorded once.']]);
            }

            $locked->forceFill([
                "{$notice}_received_on" => $receivedOn,
                "{$notice}_received_by" => trim($receivedBy),
                "{$notice}_receipt_recorded_by" => $actor->id,
                "{$notice}_receipt_recorded_at" => $this->clock->now(),
                'record_version' => (int) $locked->record_version + 1,
            ])->save();
            $timing = $locked instanceof Contract ? $this->startContractTime($locked, $receivedOn) : [];
            $this->records->audit($actor, "{$notice}.receipt.recorded", $this->entityType($locked), (string) $locked->getKey(), $this->officeOf($locked->procurement_activity_id), null, ['received_on' => $receivedOn, 'received_by' => trim($receivedBy), ...$timing], null, $requestId);

            return $locked;
        });
    }

    /**
     * The contract time runs from the supplier's receipt of the Notice to Proceed: the effectivity
     * becomes the receipt date, and when the delivery period states a number of days ("90 calendar
     * days"), the completion date is counted from it. A period in other words leaves the date unset.
     *
     * @return array<string, string|null> what was set, for the audit record
     */
    private function startContractTime(Contract $contract, string $receivedOn): array
    {
        $days = preg_match('/(\d+)\s*(?:calendar\s+)?days?/i', (string) $contract->delivery_period, $match) === 1 ? (int) $match[1] : null;
        $due = $days === null ? null : \Carbon\CarbonImmutable::parse($receivedOn)->addDays($days)->toDateString();
        $contract->forceFill(['ntp_effective_on' => $receivedOn, ...($due === null ? [] : ['completion_due_on' => $due])])->save();

        return ['contract_time_starts_on' => $receivedOn, 'completion_due_on' => $due];
    }

    private function posting(Award|Contract $record, string $what, string $reference, User $actor, ?string $requestId): Award|Contract
    {
        if (mb_strlen(trim($reference)) < 6) {
            throw new BusinessValidationException('REFERENCE_REQUIRED', 'Enter the posting reference shown on PhilGEPS.', ['reference' => ['At least 6 characters.']]);
        }

        return DB::transaction(function () use ($record, $what, $reference, $actor, $requestId): Award|Contract {
            $locked = $record::query()->whereKey($record->getKey())->lockForUpdate()->firstOrFail();

            if ($locked->philgeps_notice_reference !== null) {
                throw new BusinessValidationException('POSTING_ALREADY_RECORDED', "The PhilGEPS {$what} notice reference is already recorded.", ['reference' => ['Recorded once.']]);
            }

            $locked->forceFill([
                'philgeps_notice_reference' => trim($reference),
                'philgeps_notice_recorded_by' => $actor->id,
                'philgeps_notice_recorded_at' => $this->clock->now(),
                'record_version' => (int) $locked->record_version + 1,
            ])->save();
            $this->records->audit($actor, "{$what}.philgeps_notice.recorded", $this->entityType($locked), (string) $locked->getKey(), $this->officeOf($locked->procurement_activity_id), null, ['reference' => trim($reference), 'recorded_by_staff' => true], null, $requestId);

            return $locked;
        });
    }

    /** @param  list<string>  $permissions */
    private function authorizeAny(User $actor, array $permissions, ?int $officeId): void
    {
        $refusal = null;

        foreach ($permissions as $permission) {
            try {
                $this->authorization->authorize($actor, $permission, $officeId, 'procurement');

                return;
            } catch (ForbiddenApiException $exception) {
                $refusal = $exception;
            }
        }

        throw $refusal ?? new ForbiddenApiException('PERMISSION_DENIED', 'You do not have permission to perform this action.');
    }

    private function officeOf(string $activityId): ?int
    {
        $office = ProcurementActivity::query()->whereKey($activityId)->value('office_id');

        return $office === null ? null : (int) $office;
    }

    private function entityType(Model $record): string
    {
        return $record instanceof Award ? 'award' : 'contract';
    }
}

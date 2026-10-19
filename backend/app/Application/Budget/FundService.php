<?php

declare(strict_types=1);

namespace App\Application\Budget;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningAttachmentService;
use App\Application\Planning\ProposalPlanData;
use App\Application\Policy\NumberGenerator;
use App\Domain\Audit\AuditRecord;
use App\Models\Fund;
use App\Models\User;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/**
 * FR-BUD-001. A fund (GAA appropriation or income authority) is drafted,
 * amended while nothing is allocated from it, and recorded once its legal
 * basis and allotment are known. Only recorded funds can be allocated.
 */
final class FundService
{
    private const FIELDS = ['title', 'source', 'classification', 'class_code', 'legal_basis', 'allotment_ref', 'amount', 'awaiting_enactment', 'available_until', 'description'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly NumberGenerator $numbers,
        private readonly BudgetBalances $balances,
        private readonly PlanningAttachmentService $attachments,
        private readonly ProposalPlanData $offices,
        private readonly Clock $clock,
    ) {}

    /** @param  array<string, mixed>  $input */
    public function create(int $fiscalYear, array $input, User $actor, ?string $requestId): Fund
    {
        $this->authorization->authorize($actor, 'budget.fund.record', $this->offices->rootId(), 'budget');

        return DB::transaction(function () use ($fiscalYear, $input, $actor, $requestId): Fund {
            $fund = Fund::query()->create([
                ...$this->only($input),
                'id' => Ulid::generate()->toString(),
                'fiscal_year' => $fiscalYear,
                'business_number' => $this->numbers->next('budget.fund', ['fiscal_year' => (string) $fiscalYear]),
                'status' => 'draft',
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            $this->audit($actor, 'budget.fund.drafted', $fund, null, $this->only($input), $requestId);

            return $fund->refresh();
        });
    }

    /** @param  array<string, mixed>  $input */
    public function amend(Fund $fund, array $input, User $actor, ?string $requestId, ?string $ifMatch): Fund
    {
        $this->authorization->authorize($actor, 'budget.fund.update', $this->offices->rootId(), 'budget');

        return DB::transaction(function () use ($fund, $input, $actor, $requestId, $ifMatch): Fund {
            $locked = Fund::query()->whereKey($fund->id)->lockForUpdate()->firstOrFail();
            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatch);

            if (bccomp($this->balances->allocatedFromFund($locked->id), '0', 2) !== 0) {
                throw new BusinessValidationException(
                    'FUND_ALREADY_ALLOCATED',
                    'This fund already has confirmed allocations, so its details can no longer be amended.',
                    ['fund' => ['Amend the fund only before it is allocated.']],
                );
            }

            $old = $this->only($locked->toArray());
            $locked->fill($this->only($input));
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->audit($actor, 'budget.fund.amended', $locked, $old, $this->only($input), $requestId);

            return $locked->refresh();
        });
    }

    /** Records a draft fund, which makes it available for allocation. */
    public function record(Fund $fund, User $actor, ?string $requestId, ?string $ifMatch): Fund
    {
        $this->authorization->authorize($actor, 'budget.fund.record', $this->offices->rootId(), 'budget');

        return DB::transaction(function () use ($fund, $actor, $requestId, $ifMatch): Fund {
            $locked = Fund::query()->whereKey($fund->id)->lockForUpdate()->firstOrFail();
            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatch);

            $problem = match (true) {
                $locked->status !== 'draft' => 'Only a draft fund can be recorded.',
                $locked->awaiting_enactment => 'The fund is awaiting enactment. Amend the legal basis, allotment reference and amount once it is enacted.',
                bccomp((string) $locked->amount, '0', 2) <= 0 => 'Enter the appropriated amount first.',
                trim((string) $locked->legal_basis) === '' || in_array(trim((string) $locked->allotment_ref), ['', '—'], true) => 'Enter the legal basis and the allotment reference first.',
                default => null,
            };

            if ($problem !== null) {
                throw new BusinessValidationException('FUND_NOT_RECORDABLE', $problem, ['fund' => [$problem]]);
            }

            $locked->status = 'recorded';
            $locked->recorded_by = $actor->id;
            $locked->recorded_at = $this->clock->now();
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->audit($actor, 'budget.fund.recorded', $locked, ['status' => 'draft'], ['status' => 'recorded', 'amount' => (string) $locked->amount], $requestId);

            return $locked->refresh();
        });
    }

    public function attachDocument(Fund $fund, string $kind, UploadedFile $file, User $actor, ?string $requestId): void
    {
        $this->authorization->authorize($actor, 'budget.fund.view', $this->offices->rootId(), 'budget');
        $this->attachments->attachToRecord('fund', $fund->id, $kind, null, $this->offices->rootId(), $file, $actor, $requestId);
    }

    public function find(string $id): Fund
    {
        return Fund::query()->findOrFail($id);
    }

    /**
     * @param  array<string, mixed>  $input
     *
     * @return array<string, mixed>
     */
    private function only(array $input): array
    {
        $values = array_intersect_key($input, array_flip(self::FIELDS));

        if (array_key_exists('available_until', $values) && $values['available_until'] instanceof \DateTimeInterface) {
            $values['available_until'] = $values['available_until']->format('Y-m-d');
        }

        return $values;
    }

    /**
     * @param  array<string, mixed>|null  $old
     * @param  array<string, mixed>  $new
     */
    private function audit(User $actor, string $action, Fund $fund, ?array $old, array $new, ?string $requestId): void
    {
        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: $action,
            entityType: 'fund',
            entityId: $fund->id,
            officeId: $this->offices->rootId(),
            oldData: $old,
            newData: $new,
            requestId: $requestId,
        ));
    }
}

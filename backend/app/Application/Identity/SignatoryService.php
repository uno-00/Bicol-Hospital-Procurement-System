<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Application\Audit\AuditEventRecorder;
use App\Domain\Audit\AuditRecord;
use App\Models\SignatoryDesignation;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Exceptions\ForbiddenApiException;
use App\Support\Clock;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Who signs as each position on the printed forms. The positions and their basis in the forms:
 * the HoPE (APP, NOA, contract, NTP — IRR Sec. 7.7.5, 66), the Chief Accountant (CAF — PD 1445
 * Sec. 86), the head of the budget unit (ORS Box B — COA GAM Appendix 11), the head of the BAC
 * Secretariat (APP preparer), the Supply and/or Property Custodian (IAR acceptance — GAM Appendix 62),
 * and the official who approves Purchase Requests (GAM Appendix 60).
 *
 * The administrator records who BRHMC designated; the administrator can never be the signatory, and a
 * platform administrator account cannot hold a signing position (AGENTS.md rule 9).
 */
final class SignatoryService
{
    public const POSITIONS = [
        'hope' => 'Head of the Procuring Entity',
        'chief_accountant' => 'Chief Accountant',
        'budget_head' => 'Head, Budget Unit',
        'bac_secretariat_head' => 'Head, BAC Secretariat',
        'supply_custodian' => 'Supply and/or Property Custodian',
        'pr_approver' => 'Approving official, Purchase Requests',
    ];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly PermissionResolver $permissions,
        private readonly AuditEventRecorder $audit,
        private readonly Clock $clock,
    ) {}

    public function designate(string $position, User $user, ?string $title, string $effectiveFrom, string $basis, User $actor, ?string $requestId): SignatoryDesignation
    {
        $this->authorization->authorize($actor, 'identity.role.assign', null, 'identity');

        if (! isset(self::POSITIONS[$position])) {
            throw new BusinessValidationException('POSITION_UNKNOWN', 'Unknown signing position.', ['position' => array_keys(self::POSITIONS)]);
        }

        if ($user->id === $actor->id) {
            throw new ForbiddenApiException('SELF_DESIGNATION', 'You cannot designate yourself as a signatory. Another administrator records it from the office order.');
        }

        if ($this->permissions->isPlatformAdministrator($user) || ! $user->isAuthenticatable()) {
            throw new BusinessValidationException('SIGNATORY_NOT_ELIGIBLE', 'A platform administrator or an inactive account cannot sign procurement forms.', ['user' => ['Choose an active staff account.']]);
        }

        if (trim($basis) === '') {
            throw new BusinessValidationException('BASIS_REQUIRED', 'Give the office order or designation the position rests on.', ['basis' => ['Required.']]);
        }

        return DB::transaction(function () use ($position, $user, $title, $effectiveFrom, $basis, $actor, $requestId): SignatoryDesignation {
            $from = CarbonImmutable::parse($effectiveFrom)->startOfDay();

            // The current holder's designation ends the day before the new one starts.
            foreach (SignatoryDesignation::query()->where('position', $position)->whereNull('ended_at')->whereNull('effective_to')->lockForUpdate()->get() as $current) {
                $current->forceFill([
                    'effective_to' => $current->effective_from->greaterThanOrEqualTo($from) ? $current->effective_from->format('Y-m-d') : $from->subDay()->format('Y-m-d'),
                    'ended_by' => $actor->id, 'ended_at' => $this->clock->now(), 'end_reason' => 'Replaced by a new designation',
                ])->save();
            }

            $row = SignatoryDesignation::query()->create([
                'position' => $position, 'user_id' => $user->id, 'title' => $title !== null && trim($title) !== '' ? trim($title) : null,
                'effective_from' => $from->format('Y-m-d'), 'basis' => trim($basis), 'designated_by' => $actor->id,
            ]);
            $this->record($actor, 'identity.signatory.designated', $row, ['position' => $position, 'user_id' => $user->id, 'effective_from' => $from->format('Y-m-d'), 'basis' => trim($basis)], null, $requestId);

            return $row;
        });
    }

    public function end(SignatoryDesignation $designation, string $reason, User $actor, ?string $requestId): SignatoryDesignation
    {
        $this->authorization->authorize($actor, 'identity.role.assign', null, 'identity');

        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'Give the reason for ending the designation.', ['reason' => ['Required.']]);
        }

        if ($designation->ended_at !== null) {
            throw new BusinessValidationException('DESIGNATION_ENDED', 'This designation has already ended.', ['designation' => ['Ended.']]);
        }

        return DB::transaction(function () use ($designation, $reason, $actor, $requestId): SignatoryDesignation {
            $today = CarbonImmutable::instance($this->clock->now())->setTimezone('Asia/Manila')->format('Y-m-d');
            $designation->forceFill(['effective_to' => max($today, $designation->effective_from->format('Y-m-d')), 'ended_by' => $actor->id, 'ended_at' => $this->clock->now(), 'end_reason' => trim($reason)])->save();
            $this->record($actor, 'identity.signatory.ended', $designation, ['position' => $designation->position, 'effective_to' => $designation->effective_to?->format('Y-m-d')], trim($reason), $requestId);

            return $designation;
        });
    }

    /** @return list<array<string, mixed>> every designation, newest first, for the screens and the printed forms */
    public function all(): array
    {
        return SignatoryDesignation::query()->with('user')->orderBy('position')->orderByDesc('effective_from')->get()->map(static fn (SignatoryDesignation $row): array => [
            'id' => (string) $row->id,
            'position' => $row->position,
            'positionLabel' => self::POSITIONS[$row->position] ?? $row->position,
            'email' => $row->user?->email,
            'name' => $row->user?->name,
            'title' => $row->title ?? $row->user?->position,
            'effectiveFrom' => $row->effective_from?->format('Y-m-d'),
            'effectiveTo' => $row->effective_to?->format('Y-m-d'),
            'basis' => $row->basis,
            'endReason' => $row->end_reason,
        ])->all();
    }

    /** @param  array<string, mixed>  $after */
    private function record(User $actor, string $action, SignatoryDesignation $row, array $after, ?string $reason, ?string $requestId): void
    {
        $this->audit->record(new AuditRecord('internal_user', (string) $actor->id, $action, 'signatory_designation', (string) $row->id, $actor->office_id, null, $after, $reason, $requestId));
    }
}

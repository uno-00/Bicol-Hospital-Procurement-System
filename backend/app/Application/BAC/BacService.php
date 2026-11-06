<?php

declare(strict_types=1);

namespace App\Application\BAC;

use App\Application\Identity\AuthorizationPipeline;
use App\Application\Identity\PermissionResolver;
use App\Application\Planning\PlanningPolicyReader;
use App\Application\Procurement\ProcurementRecords;
use App\Models\BacCommittee;
use App\Models\BacCommitteeMember;
use App\Models\ProcurementActivity;
use App\Models\ProcurementAssignment;
use App\Models\ProcurementAssignmentDeclaration;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Exceptions\ForbiddenApiException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

/**
 * Phase 2.5 (FR-BAC-001 to FR-BAC-004). Committees and their members are
 * effective-dated: a change ends the old membership and starts a new one,
 * never edits it. TWG members and observers are assigned per procurement
 * activity, and evaluators act only on the activities they are assigned to.
 * Member roles are labels; authority still comes from permissions.
 */
final class BacService
{
    public const MEMBER_ROLES = ['chairperson', 'vice_chairperson', 'member', 'provisional_member', 'twg_head', 'twg_member', 'secretariat'];

    public const ASSIGNMENT_ROLES = ['twg_lead', 'twg_member', 'observer', 'inspector'];

    /** Assignments that stand in for office scope on bidding work; an inspector's covers only the contract. */
    public const BIDDING_ROLES = ['twg_lead', 'twg_member', 'observer'];

    public const COI_POLICY = 'bac.coi_declaration_required';

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementRecords $records,
        private readonly Clock $clock,
        private readonly PermissionResolver $permissions,
        private readonly PlanningPolicyReader $policies,
    ) {}

    public function createCommittee(string $kind, string $name, string $basis, string $effectiveFrom, ?string $effectiveTo, User $actor, ?string $requestId): BacCommittee
    {
        $this->authorization->authorize($actor, 'bac.committee.manage', null, 'bac');

        if (! in_array($kind, ['bac', 'twg'], true)) {
            throw new BusinessValidationException('BAC_COMMITTEE_KIND_UNKNOWN', 'A committee is a BAC or a TWG.', ['kind' => ['Use bac or twg.']]);
        }

        return DB::transaction(function () use ($kind, $name, $basis, $effectiveFrom, $effectiveTo, $actor, $requestId): BacCommittee {
            $committee = BacCommittee::query()->create([
                'id' => Ulid::generate()->toString(), 'kind' => $kind, 'name' => $name, 'basis' => $basis,
                'effective_from' => $effectiveFrom, 'effective_to' => $effectiveTo, 'created_by' => $actor->id, 'record_version' => 1,
            ]);
            $this->records->audit($actor, 'bac.committee.created', 'bac_committee', $committee->id, null, null, $committee->only(['kind', 'name', 'basis', 'effective_from', 'effective_to']), null, $requestId);

            return $committee;
        });
    }

    public function addMember(BacCommittee $committee, int $userId, string $role, string $effectiveFrom, User $actor, ?string $requestId, ?string $basis = null): BacCommitteeMember
    {
        $this->authorization->authorize($actor, 'bac.member.manage', null, 'bac');

        if (! in_array($role, self::MEMBER_ROLES, true)) {
            throw new BusinessValidationException('BAC_MEMBER_ROLE_UNKNOWN', 'Unknown member role.', ['member_role' => self::MEMBER_ROLES]);
        }

        $member = User::query()->findOrFail($userId);

        if ($this->permissions->isPlatformAdministrator($member)) {
            throw new BusinessValidationException('BAC_MEMBER_IS_ADMIN', 'A platform administrator cannot sit on a committee.', ['user_id' => ['Choose a staff account without administrator rights.']]);
        }

        // IRR of RA No. 12009, Sec. 41.2.5: the HoPE may not be a BAC member, and the Chief Accountant
        // may not be a regular member. Who holds those offices comes from the Signatories register.
        if ($committee->kind === 'bac') {
            $holds = fn (string $position): bool => \App\Models\SignatoryDesignation::query()
                ->where('position', $position)->where('user_id', $member->id)->whereNull('ended_at')
                ->whereDate('effective_from', '<=', $effectiveFrom)
                ->where(fn ($q) => $q->whereNull('effective_to')->orWhereDate('effective_to', '>=', $effectiveFrom))
                ->exists();

            if ($holds('hope')) {
                throw new BusinessValidationException('BAC_MEMBER_IS_HOPE', 'The Head of the Procuring Entity may not be a member of the BAC (IRR Sec. 41.2.5).', ['user_id' => ['Choose another person.']]);
            }

            if (in_array($role, ['chairperson', 'vice_chairperson', 'member'], true) && $holds('chief_accountant')) {
                throw new BusinessValidationException('BAC_MEMBER_IS_CHIEF_ACCOUNTANT', 'The Chief Accountant may not be a regular member of the BAC (IRR Sec. 41.2.5).', ['user_id' => ['Choose another person, or a non-voting role.']]);
            }
        }

        return DB::transaction(function () use ($committee, $member, $role, $effectiveFrom, $actor, $requestId, $basis): BacCommitteeMember {
            $open = BacCommitteeMember::query()->where('bac_committee_id', $committee->id)->where('user_id', $member->id)->whereNull('effective_to')->lockForUpdate()->first();

            if ($open !== null) {
                throw new BusinessValidationException('BAC_MEMBER_ALREADY_ACTIVE', $member->name.' is already a member. End the membership first to change the role.', ['user_id' => ['Already a member.']]);
            }

            $row = BacCommitteeMember::query()->create([
                'bac_committee_id' => $committee->id, 'user_id' => $member->id, 'member_role' => $role, 'basis' => $basis === null || trim($basis) === '' ? null : trim($basis), 'effective_from' => $effectiveFrom, 'added_by' => $actor->id,
            ]);
            $this->records->audit($actor, 'bac.member.added', 'bac_committee', $committee->id, null, null, ['user_id' => $member->id, 'member_role' => $role, 'effective_from' => $effectiveFrom, 'basis' => $row->basis], $row->basis, $requestId);

            return $row;
        });
    }

    public function endMember(BacCommitteeMember $membership, string $effectiveTo, string $reason, User $actor, ?string $requestId): BacCommitteeMember
    {
        $this->authorization->authorize($actor, 'bac.member.manage', null, 'bac');

        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A reason is required for this action.', ['reason' => ['Give the reason.']]);
        }

        return DB::transaction(function () use ($membership, $effectiveTo, $reason, $actor, $requestId): BacCommitteeMember {
            $locked = BacCommitteeMember::query()->whereKey($membership->id)->lockForUpdate()->firstOrFail();

            if ($locked->effective_to !== null) {
                throw new BusinessValidationException('BAC_MEMBER_ALREADY_ENDED', 'This membership has already ended.', ['membership' => ['Already ended.']]);
            }

            $locked->effective_to = $effectiveTo;
            $locked->end_reason = $reason;
            $locked->save();
            $this->records->audit($actor, 'bac.member.ended', 'bac_committee', $locked->bac_committee_id, null, null, ['user_id' => $locked->user_id, 'effective_to' => $effectiveTo], $reason, $requestId);

            return $locked;
        });
    }

    /**
     * The BAC members seated today, for the opening's attendance roster.
     *
     * @return list<array{user_id: int, member_role: string}>
     */
    public function activeBacMembers(): array
    {
        $today = $this->clock->now()->format('Y-m-d');

        return BacCommitteeMember::query()
            ->where('effective_from', '<=', $today)
            ->where(fn ($query) => $query->whereNull('effective_to')->orWhere('effective_to', '>=', $today))
            ->whereIn('member_role', ['chairperson', 'vice_chairperson', 'member', 'provisional_member'])
            ->whereHas('committee', fn ($query) => $query->where('kind', 'bac')->where('effective_from', '<=', $today)->where(fn ($q) => $q->whereNull('effective_to')->orWhere('effective_to', '>=', $today)))
            ->orderBy('id')
            ->get(['user_id', 'member_role'])
            ->map(static fn ($member): array => ['user_id' => (int) $member->user_id, 'member_role' => (string) $member->member_role])
            ->all();
    }

    /** True when the user is an active BAC (not TWG) member today. */
    public function isActiveBacMember(int $userId): bool
    {
        $today = $this->clock->now()->format('Y-m-d');

        return BacCommitteeMember::query()
            ->where('user_id', $userId)
            ->where('effective_from', '<=', $today)
            ->where(fn ($query) => $query->whereNull('effective_to')->orWhere('effective_to', '>=', $today))
            ->whereIn('member_role', ['chairperson', 'vice_chairperson', 'member', 'provisional_member'])
            ->whereHas('committee', fn ($query) => $query->where('kind', 'bac')->where('effective_from', '<=', $today)->where(fn ($q) => $q->whereNull('effective_to')->orWhere('effective_to', '>=', $today)))
            ->exists();
    }

    public function assign(ProcurementActivity $activity, int $userId, string $role, User $actor, ?string $requestId): ProcurementAssignment
    {
        $this->authorization->authorize($actor, 'bac.twg.assign', $activity->office_id, 'bac');

        if (! in_array($role, self::ASSIGNMENT_ROLES, true)) {
            throw new BusinessValidationException('ASSIGNMENT_ROLE_UNKNOWN', 'Unknown assignment role.', ['role' => self::ASSIGNMENT_ROLES]);
        }

        return DB::transaction(function () use ($activity, $userId, $role, $actor, $requestId): ProcurementAssignment {
            $existing = ProcurementAssignment::query()->where('procurement_activity_id', $activity->id)->where('user_id', $userId)->whereNull('released_at')->lockForUpdate()->first();

            if ($existing !== null) {
                throw new BusinessValidationException('ALREADY_ASSIGNED', 'This person is already assigned to the activity.', ['user_id' => ['Already assigned.']]);
            }

            $assignment = ProcurementAssignment::query()->create([
                'procurement_activity_id' => $activity->id, 'user_id' => User::query()->findOrFail($userId)->id, 'role' => $role, 'assigned_by' => $actor->id, 'assigned_at' => $this->clock->now(),
            ]);
            $this->records->audit($actor, 'bac.assignment.created', 'procurement_activity', $activity->id, $activity->office_id, null, ['user_id' => $userId, 'role' => $role], null, $requestId);

            return $assignment;
        });
    }

    public function release(ProcurementAssignment $assignment, string $reason, User $actor, ?string $requestId): ProcurementAssignment
    {
        $activity = ProcurementActivity::query()->findOrFail($assignment->procurement_activity_id);
        $this->authorization->authorize($actor, 'bac.twg.assign', $activity->office_id, 'bac');

        return DB::transaction(function () use ($assignment, $activity, $reason, $actor, $requestId): ProcurementAssignment {
            $locked = ProcurementAssignment::query()->whereKey($assignment->id)->lockForUpdate()->firstOrFail();
            $locked->released_at = $this->clock->now();
            $locked->release_reason = $reason;
            $locked->save();
            $this->records->audit($actor, 'bac.assignment.released', 'procurement_activity', $activity->id, $activity->office_id, null, ['user_id' => $locked->user_id], $reason, $requestId);

            return $locked;
        });
    }

    /**
     * docs/10 §15: TWG members and observers act on assigned procurements only.
     * Their assignment stands in for office scope; the permission is still checked.
     */
    public function authorizeOnActivity(User $actor, string $permission, ProcurementActivity $activity, string $module, array $roles = self::BIDDING_ROLES): void
    {
        $this->authorization->authorize($actor, $permission, $this->isAssigned($activity, $actor, $roles) ? null : (int) $activity->office_id, $module);
    }

    /**
     * An active assignment of the user to the activity. When BRHMC activates the
     * policy `bac.coi_declaration_required`, the assignment counts only once
     * its latest conflict-of-interest declaration is "no_conflict".
     */
    public function isAssigned(ProcurementActivity $activity, User $user, array $roles = ['twg_lead', 'twg_member']): bool
    {
        $assignment = ProcurementAssignment::query()
            ->where('procurement_activity_id', $activity->id)
            ->where('user_id', $user->id)
            ->whereIn('role', $roles)
            ->whereNull('released_at')
            ->first();

        if ($assignment === null) {
            return false;
        }

        if ($this->policies->activeVersion(self::COI_POLICY) === null) {
            return true;
        }

        return ProcurementAssignmentDeclaration::query()->where('procurement_assignment_id', $assignment->id)->latest('id')->value('declaration') === 'no_conflict';
    }

    /** The assigned person declares, in their own name, whether they have a conflict of interest. */
    public function declare(ProcurementAssignment $assignment, string $declaration, string $statement, User $actor, ?string $requestId): ProcurementAssignmentDeclaration
    {
        if ((int) $assignment->user_id !== (int) $actor->id) {
            throw new ForbiddenApiException('FORBIDDEN', 'Only the assigned person makes their own declaration.');
        }

        if (! in_array($declaration, ['no_conflict', 'conflict'], true) || trim($statement) === '') {
            throw new BusinessValidationException('DECLARATION_INVALID', 'Declare no_conflict or conflict, with a statement.', ['declaration' => ['no_conflict', 'conflict']]);
        }

        if ($assignment->released_at !== null) {
            throw new BusinessValidationException('ASSIGNMENT_RELEASED', 'This assignment was released.', ['assignment' => ['Released.']]);
        }

        return DB::transaction(function () use ($assignment, $declaration, $statement, $actor, $requestId): ProcurementAssignmentDeclaration {
            $row = ProcurementAssignmentDeclaration::query()->create([
                'procurement_assignment_id' => $assignment->id, 'declaration' => $declaration, 'statement' => $statement,
                'declared_by' => $actor->id, 'declared_at' => $this->clock->now(),
            ]);
            $activity = ProcurementActivity::query()->findOrFail($assignment->procurement_activity_id);
            $this->records->audit($actor, 'bac.assignment.declared', 'procurement_activity', $activity->id, $activity->office_id, null, ['assignment_id' => $assignment->id, 'declaration' => $declaration], $statement, $requestId);

            return $row;
        });
    }
}

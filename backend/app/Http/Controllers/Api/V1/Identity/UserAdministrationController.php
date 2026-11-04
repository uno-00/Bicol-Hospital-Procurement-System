<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Identity;

use App\Application\Identity\UserAdministrationQuery;
use App\Application\Identity\UserAdministrationService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\User;
use App\Models\UserRole;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Staff account administration (Administration → Users). Rules live in UserAdministrationService. */
final class UserAdministrationController extends Controller
{
    private const SCOPES = 'in:own_office,own_and_descendants,agency_wide';

    public function __construct(
        private readonly UserAdministrationService $users,
        private readonly UserAdministrationQuery $query,
    ) {}

    public function workspace(Request $request): JsonResponse
    {
        return ApiResponse::data($this->query->workspace($this->actor($request)));
    }

    /**
     * The staff directory every signed-in person may read: names, positions, offices and roles of the
     * active accounts, so people pickers (committee members, inspectors, signatories) list everyone.
     * No contact details or account status beyond active.
     */
    public function directory(): JsonResponse
    {
        return ApiResponse::data($this->query->directory());
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255'],
            'office_code' => ['required', 'string', 'max:32'],
            'scope' => ['required', 'string', self::SCOPES],
            'employee_number' => ['nullable', 'string', 'max:32'],
            'position' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:32'],
        ]);
        $created = $this->users->create($validated, $this->actor($request), $this->requestId($request));

        return ApiResponse::data(['id' => $created['user']->email, 'temporary_password' => $created['temporary_password']], status: 201);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'office_code' => ['sometimes', 'string', 'max:32'],
            'scope' => ['sometimes', 'string', self::SCOPES],
            'employee_number' => ['sometimes', 'nullable', 'string', 'max:32'],
            'position' => ['sometimes', 'nullable', 'string', 'max:255'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:32'],
        ]);
        $updated = $this->users->update($user, $validated, $this->actor($request), $request->headers->get('If-Match'), $this->requestId($request));

        return ApiResponse::data(['id' => $updated->email, 'record_version' => (int) $updated->record_version]);
    }

    public function status(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate(['action' => ['required', 'string', 'in:lock,unlock,disable,reactivate'], 'reason' => ['required', 'string', 'max:500']]);
        $changed = $this->users->changeStatus($user, $validated['action'], $validated['reason'], $this->actor($request), $request->headers->get('If-Match'), $this->requestId($request));

        return ApiResponse::data(['id' => $changed->email, 'status' => $changed->auth_status?->value, 'record_version' => (int) $changed->record_version]);
    }

    public function resetPassword(Request $request, User $user): JsonResponse
    {
        $password = $this->users->resetPassword($user, $this->actor($request), $this->requestId($request));

        return ApiResponse::data(['id' => $user->email, 'temporary_password' => $password]);
    }

    /** The signed-in person changes their own password. */
    public function changeOwnPassword(Request $request): JsonResponse
    {
        $validated = $request->validate(['current_password' => ['required', 'string'], 'new_password' => ['required', 'string', 'max:255']]);
        $this->users->changeOwnPassword($this->actor($request), $validated['current_password'], $validated['new_password'], $this->requestId($request));

        return ApiResponse::data(['changed' => true]);
    }

    public function assignRole(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'role_code' => ['required', 'string', 'max:64'],
            'effective_from' => ['required', 'date_format:Y-m-d'],
            'effective_to' => ['nullable', 'date_format:Y-m-d'],
            'basis' => ['required', 'string', 'max:255'],
        ]);
        $assignment = $this->users->assignRole($user, $validated['role_code'], $validated['effective_from'], $validated['effective_to'] ?? null, $validated['basis'], $this->actor($request), $this->requestId($request));

        return ApiResponse::data(['id' => (string) $assignment->id], status: 201);
    }

    public function endRole(Request $request, User $user, UserRole $assignment): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'max:500']]);
        $ended = $this->users->endRole($user, $assignment, $validated['reason'], $this->actor($request), $this->requestId($request));

        return ApiResponse::data(['id' => (string) $ended->id, 'effective_to' => $ended->effective_to?->format('Y-m-d')]);
    }

    private function actor(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    private function requestId(Request $request): ?string
    {
        return $request->attributes->get(AssignRequestId::ATTRIBUTE);
    }
}

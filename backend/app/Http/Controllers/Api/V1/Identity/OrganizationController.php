<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Identity;

use App\Application\Identity\OrganizationAdministrationService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\Office;
use App\Models\Role;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Administration → Offices and Roles: create and change offices and role bundles. */
final class OrganizationController extends Controller
{
    public function storeOffice(Request $request, OrganizationAdministrationService $service): JsonResponse
    {
        $v = $request->validate([
            'code' => ['required', 'string', 'max:32'],
            'name' => ['required', 'string', 'max:255'],
            'type' => ['required', 'string'],
            'parent_code' => ['nullable', 'string', 'max:32'],
        ]);
        $office = $service->createOffice($v['code'], $v['name'], $v['type'], $v['parent_code'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $office->id, 'code' => $office->code], status: 201);
    }

    public function updateOffice(Office $office, Request $request, OrganizationAdministrationService $service): JsonResponse
    {
        $v = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'type' => ['sometimes', 'string'],
            'parent_code' => ['sometimes', 'nullable', 'string', 'max:32'],
            'status' => ['sometimes', 'string'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);
        $changes = array_intersect_key($v, array_flip(['name', 'type', 'parent_code', 'status']));
        $office = $service->updateOffice($office, $changes, $v['reason'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $office->id, 'code' => $office->code, 'status' => $office->status]);
    }

    public function storeRole(Request $request, OrganizationAdministrationService $service): JsonResponse
    {
        $v = $request->validate(['code' => ['required', 'string', 'max:64'], 'name' => ['required', 'string', 'max:255']]);
        $role = $service->createRole($v['code'], $v['name'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $role->id, 'code' => $role->code], status: 201);
    }

    public function setRolePermissions(Role $role, Request $request, OrganizationAdministrationService $service): JsonResponse
    {
        $v = $request->validate([
            'permissions' => ['present', 'array'],
            'permissions.*' => ['string', 'max:128'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);
        $service->setRolePermissions($role, $v['permissions'], $v['reason'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['code' => $role->code, 'permissions' => $role->permissions()->pluck('code')->sort()->values()->all()]);
    }

    private function user(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    private function requestId(Request $request): ?string
    {
        $id = $request->attributes->get(AssignRequestId::ATTRIBUTE);

        return is_string($id) ? $id : null;
    }
}

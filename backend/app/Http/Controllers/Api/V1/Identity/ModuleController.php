<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Identity;

use App\Http\Controllers\Controller;
use App\Models\Module;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;

final class ModuleController extends Controller
{
    public function index(): JsonResponse
    {
        $modules = Module::query()
            ->orderBy('code')
            ->get(['code', 'name', 'is_enabled']);

        return ApiResponse::data($modules);
    }

    /** Modules the platform cannot run without; they are never switched off. */
    private const CORE = ['identity', 'admin', 'audit', 'workflow', 'policy'];

    /** Switches a module on or off, with the reason, recorded in the audit trail. */
    public function toggle(string $code, \Illuminate\Http\Request $request): JsonResponse
    {
        $validated = $request->validate(['enabled' => ['required', 'boolean'], 'reason' => ['required', 'string', 'min:5', 'max:500']]);
        $module = Module::query()->where('code', $code)->firstOrFail();

        if (! $validated['enabled'] && in_array($module->code, self::CORE, true)) {
            throw new \App\Support\Api\Exceptions\BusinessValidationException('MODULE_CORE', 'This module is part of the platform and cannot be switched off.', ['code' => ['Core module.']]);
        }

        $before = (bool) $module->is_enabled;
        $module->is_enabled = (bool) $validated['enabled'];
        $module->save();
        app(\App\Application\Audit\AuditEventRecorder::class)->record(new \App\Domain\Audit\AuditRecord('internal_user', (string) $request->user()?->id, 'admin.module.toggled', 'module', $module->code, $request->user()?->office_id, ['enabled' => $before], ['enabled' => (bool) $module->is_enabled], $validated['reason'], $request->attributes->get(\App\Http\Middleware\AssignRequestId::ATTRIBUTE)));

        return ApiResponse::data(['code' => $module->code, 'enabled' => (bool) $module->is_enabled]);
    }

    /** Everything the Administration screens show besides the accounts, by permission. */
    public function workspace(\Illuminate\Http\Request $request, \App\Application\Identity\PlatformAdministrationQuery $query): JsonResponse
    {
        return ApiResponse::data($query->workspace($request->user()));
    }
}

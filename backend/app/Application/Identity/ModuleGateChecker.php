<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Models\Module;

final class ModuleGateChecker
{
    public function isEnabled(string $moduleCode): bool
    {
        $module = Module::query()->where('code', $moduleCode)->first();

        return $module !== null && $module->is_enabled;
    }
}

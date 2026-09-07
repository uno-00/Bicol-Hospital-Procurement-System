<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Policy;

use App\Application\Policy\NumberGenerator;
use App\Http\Controllers\Controller;
use App\Models\NumberingScheme;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class NumberingController extends Controller
{
    public function index(): JsonResponse
    {
        $schemes = NumberingScheme::query()
            ->orderBy('code')
            ->get()
            ->map(fn (NumberingScheme $scheme): array => [
                'code' => $scheme->code,
                'name' => $scheme->name,
                'format_template' => $scheme->format_template,
                'scope' => $scheme->scope,
                'reset_period' => $scheme->reset_period,
                'status' => $scheme->status,
            ]);

        return ApiResponse::data($schemes->all());
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:64'],
            'name' => ['required', 'string', 'max:255'],
            'format_template' => ['required', 'string', 'max:255'],
            'scope' => ['nullable', 'string', 'max:32'],
            'reset_period' => ['nullable', 'string', 'max:16'],
            'config' => ['nullable', 'array'],
        ]);

        $scheme = NumberingScheme::query()->create([
            'code' => $validated['code'],
            'name' => $validated['name'],
            'format_template' => $validated['format_template'],
            'scope' => $validated['scope'] ?? 'agency',
            'reset_period' => $validated['reset_period'] ?? 'fiscal_year',
            'config' => $validated['config'] ?? null,
            'status' => 'active',
        ]);

        return ApiResponse::data([
            'code' => $scheme->code,
            'name' => $scheme->name,
            'format_template' => $scheme->format_template,
        ], status: 201);
    }

    public function allocateProbe(Request $request, NumberGenerator $generator): JsonResponse
    {
        $validated = $request->validate([
            'scheme_code' => ['nullable', 'string', 'max:64'],
            'fiscal_year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'office_code' => ['nullable', 'string', 'max:64'],
        ]);

        $context = array_filter([
            'fiscal_year' => isset($validated['fiscal_year']) ? (string) $validated['fiscal_year'] : null,
            'office_code' => $validated['office_code'] ?? null,
        ]);

        $number = $generator->next(
            $validated['scheme_code'] ?? 'platform.probe',
            $context,
        );

        return ApiResponse::data(['number' => $number], status: 201);
    }
}

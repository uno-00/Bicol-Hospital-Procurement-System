<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Policy;

use App\Application\Policy\PolicyVersionService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use App\Support\Api\ApiResponse;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class LegalPolicyController extends Controller
{
    public function index(): JsonResponse
    {
        $policies = LegalPolicy::query()
            ->with(['versions' => fn ($query) => $query->orderByDesc('version_number')])
            ->orderBy('code')
            ->get()
            ->map(fn (LegalPolicy $policy): array => $this->policyPayload($policy));

        return ApiResponse::data($policies->all());
    }

    public function show(string $code): JsonResponse
    {
        $policy = LegalPolicy::query()
            ->where('code', $code)
            ->with(['versions' => fn ($query) => $query->orderByDesc('version_number')->with('rules')])
            ->firstOrFail();

        return ApiResponse::data($this->policyPayload($policy, includeRules: true));
    }

    public function storeVersion(string $code, Request $request, PolicyVersionService $service): JsonResponse
    {
        $policy = LegalPolicy::query()->where('code', $code)->firstOrFail();

        $validated = $request->validate([
            'legal_source' => ['required', 'string', 'max:255'],
            'section_reference' => ['nullable', 'string', 'max:255'],
        ]);

        /** @var \App\Models\User $user */
        $user = $request->user();

        $version = $service->createDraftVersion(
            policy: $policy,
            legalSource: $validated['legal_source'],
            sectionReference: $validated['section_reference'] ?? null,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return ApiResponse::data($this->versionPayload($version->load('rules')), status: 201);
    }

    public function upsertRule(
        string $code,
        int $version,
        Request $request,
        PolicyVersionService $service,
    ): JsonResponse {
        $policyVersion = $this->findVersion($code, $version);

        $validated = $request->validate([
            'parameter' => ['required', 'string', 'max:128'],
            // Any JSON value: a number, text, true/false, a list or an object.
            'value' => ['present'],
            'applicability' => ['nullable', 'array'],
        ]);

        /** @var \App\Models\User $user */
        $user = $request->user();

        $rule = $service->upsertRule(
            version: $policyVersion,
            parameter: $validated['parameter'],
            value: $validated['value'],
            applicability: $validated['applicability'] ?? null,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return ApiResponse::data([
            'id' => $rule->id,
            'parameter' => $rule->parameter,
            'value' => $rule->value,
            'applicability' => $rule->applicability,
        ]);
    }

    public function activate(
        string $code,
        int $version,
        Request $request,
        PolicyVersionService $service,
    ): JsonResponse {
        $policyVersion = $this->findVersion($code, $version);

        $validated = $request->validate([
            'effective_from' => ['required', 'date'],
        ]);

        /** @var \App\Models\User $user */
        $user = $request->user();

        $activated = $service->activate(
            version: $policyVersion,
            effectiveFrom: CarbonImmutable::parse($validated['effective_from']),
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data($this->versionPayload($activated->load('rules')));
    }

    private function findVersion(string $code, int $versionNumber): LegalPolicyVersion
    {
        return LegalPolicyVersion::query()
            ->whereHas('policy', fn ($query) => $query->where('code', $code))
            ->where('version_number', $versionNumber)
            ->firstOrFail();
    }

    /** @return array<string, mixed> */
    private function policyPayload(LegalPolicy $policy, bool $includeRules = false): array
    {
        return [
            'code' => $policy->code,
            'title' => $policy->title,
            'status' => $policy->status,
            'active_version' => $policy->activeVersion()?->only([
                'id',
                'version_number',
                'effective_from',
                'effective_to',
                'status',
            ]),
            'versions' => $policy->versions
                ->map(fn (LegalPolicyVersion $version): array => $this->versionPayload(
                    $includeRules ? $version : $version->withoutRelations(),
                    includeRules: $includeRules,
                ))
                ->all(),
        ];
    }

    /** @return array<string, mixed> */
    private function versionPayload(LegalPolicyVersion $version, bool $includeRules = true): array
    {
        $payload = [
            'id' => $version->id,
            'version_number' => $version->version_number,
            'legal_source' => $version->legal_source,
            'section_reference' => $version->section_reference,
            'effective_from' => $version->effective_from?->format('Y-m-d'),
            'effective_to' => $version->effective_to?->format('Y-m-d'),
            'status' => $version->status->value,
            'record_version' => $version->record_version,
            'activated_at' => $version->activated_at?->toAtomString(),
        ];

        if ($includeRules && $version->relationLoaded('rules')) {
            $payload['rules'] = $version->rules
                ->map(fn ($rule): array => [
                    'parameter' => $rule->parameter,
                    'value' => $rule->value,
                    'applicability' => $rule->applicability,
                ])
                ->all();
        }

        return $payload;
    }
}

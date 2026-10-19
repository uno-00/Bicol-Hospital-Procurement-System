<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\DbmPackageService;
use App\Application\Planning\IndicativeAppService;
use App\Application\Planning\PlanningAttachmentService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\PlanningDbmPackage;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class DbmPackageController extends Controller
{
    public function store(string $app, Request $request, IndicativeAppService $apps, DbmPackageService $packages): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $details = $request->validate([
            'title' => ['sometimes', 'string', 'max:255'],
            'purpose' => ['sometimes', 'string', 'max:2000'],
        ]);

        $package = $packages->prepare($apps->find($app), $user, $request->attributes->get(AssignRequestId::ATTRIBUTE), $details);

        return ApiResponse::data(self::payload($package), status: 201);
    }

    public function attachDocument(string $package, Request $request, DbmPackageService $packages): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'kind' => ['required', 'string', 'max:64'],
            'file' => ['required', 'file', 'max:10240'],
        ]);

        $packages->attachDocument($packages->find($package), $validated['kind'], $validated['file'], $user, $request->attributes->get(AssignRequestId::ATTRIBUTE));

        return ApiResponse::data(['attached' => true], status: 201);
    }

    public function show(string $package, DbmPackageService $packages): JsonResponse
    {
        return ApiResponse::data(self::payload($packages->find($package)));
    }

    public function recordExternalSubmission(string $package, Request $request, DbmPackageService $packages): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'external_reference' => ['required', 'string', 'max:128'],
            'submitted_on' => ['required', 'date_format:Y-m-d'],
            'remarks' => ['nullable', 'string', 'max:2000'],
            'evidence' => ['required', 'file', 'max:10240'],
            'channel' => ['nullable', 'string', 'max:128'],
            'received_by' => ['nullable', 'string', 'max:255'],
        ]);

        $record = $packages->recordExternalSubmission(
            package: $packages->find($package),
            externalReference: $validated['external_reference'],
            submittedOn: $validated['submitted_on'],
            remarks: $validated['remarks'] ?? null,
            evidence: $validated['evidence'],
            submissionDetails: array_filter(['channel' => $validated['channel'] ?? null, 'receivedBy' => $validated['received_by'] ?? null], static fn ($value): bool => $value !== null),
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data(self::payload($record));
    }

    /** @return array<string, mixed> */
    private static function payload(PlanningDbmPackage $package): array
    {
        return [
            'id' => $package->id,
            'budget_call_id' => $package->budget_call_id,
            'app_version_id' => $package->app_version_id,
            'ppmp_version_id' => $package->ppmp_version_id,
            'bp202_wfp_package_id' => $package->bp202_wfp_package_id,
            'status' => $package->status,
            'manifest' => $package->manifest,
            'manifest_hash' => $package->manifest_hash,
            'prepared_by' => $package->prepared_by,
            'prepared_at' => $package->prepared_at?->toIso8601String(),
            'external_submission' => $package->external_reference === null ? null : [
                'reference' => $package->external_reference,
                'submitted_on' => $package->external_submitted_on?->format('Y-m-d'),
                'remarks' => $package->external_remarks,
                'recorded_by' => $package->external_recorded_by,
                'recorded_at' => $package->external_recorded_at?->toIso8601String(),
                'evidence' => app(PlanningAttachmentService::class)->summary($package->evidence_artifact_id),
                'confirmed_by_integration' => false,
            ],
            'submitted_to_dbm_by_system' => false,
            'record_version' => $package->record_version,
        ];
    }
}

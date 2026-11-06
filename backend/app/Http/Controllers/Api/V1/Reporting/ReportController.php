<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Reporting;

use App\Application\Platform\SearchService;
use App\Application\Reporting\ReportService;
use App\Http\Controllers\Api\V1\Concerns\RunsTransitions;
use App\Http\Controllers\Controller;
use App\Infrastructure\Reporting\ReportExporter;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Phase 5: report catalogue, runs and exports, run history, dashboards; and search (FR-PLT-007). */
final class ReportController extends Controller
{
    use RunsTransitions;

    public function catalog(Request $request, ReportService $reports): JsonResponse
    {
        return ApiResponse::data(['reports' => $reports->catalog($this->user($request))]);
    }

    public function run(string $code, Request $request, ReportService $reports, ReportExporter $exporter): Response
    {
        $validated = $request->validate([
            'format' => ['nullable', 'in:'.implode(',', ReportService::FORMATS)],
            'fiscal_year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'office_code' => ['nullable', 'string', 'max:32'],
            'category' => ['nullable', 'string', 'max:128'],
            'mode' => ['nullable', 'string', 'max:64'],
            'status' => ['nullable', 'string', 'max:32'],
            'within_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'semester' => ['nullable', 'integer', 'in:1,2'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d'],
            'entity_type' => ['nullable', 'string', 'max:64'],
            'entity_id' => ['nullable', 'string', 'max:64'],
            'action' => ['nullable', 'string', 'max:128'],
        ]);
        $format = $validated['format'] ?? 'json';
        unset($validated['format']);
        $user = $this->user($request);
        $result = $reports->run($code, array_filter($validated, static fn ($v): bool => $v !== null), $format, $user, $this->requestId($request));
        $file = $code.'-'.now('Asia/Manila')->format('Ymd-His');

        return match ($format) {
            'csv' => response($exporter->csv($result['columns'], $result['rows']), 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="'.$file.'.csv"', 'Cache-Control' => 'no-store']),
            'xlsx' => response($exporter->xlsx($result['title'], $result['columns'], $result['rows']), 200, ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition' => 'attachment; filename="'.$file.'.xlsx"', 'Cache-Control' => 'no-store']),
            'pdf' => response($exporter->pdf($result['title'], $result['columns'], $result['rows'], $result['filters'], $user->name, now('Asia/Manila')->format('Y-m-d H:i')), 200, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'attachment; filename="'.$file.'.pdf"', 'Cache-Control' => 'no-store']),
            default => ApiResponse::data($result),
        };
    }

    public function history(Request $request, ReportService $reports): JsonResponse
    {
        return ApiResponse::data(['runs' => $reports->history($this->user($request))]);
    }

    public function dashboard(Request $request, ReportService $reports): JsonResponse
    {
        return ApiResponse::data($reports->dashboard($this->user($request), false));
    }

    public function managementDashboard(Request $request, ReportService $reports): JsonResponse
    {
        return ApiResponse::data($reports->dashboard($this->user($request), true));
    }

    public function search(Request $request, SearchService $search): JsonResponse
    {
        $validated = $request->validate(['q' => ['required', 'string', 'max:100']]);

        return ApiResponse::data(['results' => $search->search($this->user($request), $validated['q'])]);
    }
}

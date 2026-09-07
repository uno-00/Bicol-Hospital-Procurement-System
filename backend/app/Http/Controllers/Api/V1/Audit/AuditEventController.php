<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Audit;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Audit\AuditScopeFilter;
use App\Domain\Audit\AuditRecord;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\AuditEvent;
use App\Models\User;
use App\Support\Api\ApiResponse;
use App\Support\Api\Pagination\PageSpec;
use App\Support\Clock;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class AuditEventController extends Controller
{
    public function __construct(private readonly Clock $clock) {}

    public function index(Request $request, AuditScopeFilter $scopeFilter): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $page = PageSpec::fromRequest(
            $request,
            allowedSorts: ['sequence', 'occurred_at', 'action'],
            allowedFilters: ['entity_type', 'entity_id', 'action', 'actor_id'],
            defaultSort: '-sequence',
        );

        $query = AuditEvent::query();
        $scopeFilter->apply($query, $user);

        foreach ($page->filters as $field => $value) {
            $query->where($field, $value);
        }

        if ($request->filled('occurred_from')) {
            $query->where('occurred_at', '>=', $request->string('occurred_from'));
        }

        if ($request->filled('occurred_to')) {
            $query->where('occurred_at', '<=', $request->string('occurred_to'));
        }

        $sort = ltrim($page->sort ?? 'sequence', '-');
        $query->orderBy($sort, $page->sortDescending ? 'desc' : 'asc');

        $paginator = $query->paginate(perPage: $page->perPage, page: $page->page);

        return ApiResponse::data(
            $paginator->items(),
            $page->paginationMeta($paginator->total(), $paginator->lastPage()),
        );
    }

    public function export(Request $request, AuditScopeFilter $scopeFilter, AuditEventRecorder $recorder): StreamedResponse
    {
        /** @var User $user */
        $user = $request->user();

        $query = AuditEvent::query()->orderBy('sequence');
        $scopeFilter->apply($query, $user);

        if ($request->filled('entity_type')) {
            $query->where('entity_type', $request->string('entity_type'));
        }

        if ($request->filled('entity_id')) {
            $query->where('entity_id', $request->string('entity_id'));
        }

        $events = $query->get();
        $requestId = $request->attributes->get(AssignRequestId::ATTRIBUTE);

        $recorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $user->id,
            action: 'audit.trail.exported',
            entityType: 'audit_export',
            entityId: 'export-'.$this->clock->now()->format('YmdHis'),
            officeId: $user->office_id,
            newData: [
                'event_count' => $events->count(),
                'filters' => $request->only(['entity_type', 'entity_id', 'occurred_from', 'occurred_to']),
            ],
            requestId: is_string($requestId) ? $requestId : null,
        ));

        return response()->streamDownload(function () use ($events): void {
            echo json_encode($events->toArray(), JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT);
        }, 'audit-export-'.now()->format('Ymd-His').'.json', [
            'Content-Type' => 'application/json',
        ]);
    }
}

<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Policy;

use App\Application\Policy\ReferenceListResolver;
use App\Http\Controllers\Controller;
use App\Models\ReferenceList;
use App\Models\ReferenceListItem;
use App\Support\Api\ApiResponse;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class ReferenceListController extends Controller
{
    public function index(): JsonResponse
    {
        $lists = ReferenceList::query()
            ->orderBy('code')
            ->get()
            ->map(fn (ReferenceList $list): array => [
                'code' => $list->code,
                'name' => $list->name,
                'status' => $list->status,
            ]);

        return ApiResponse::data($lists->all());
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:64'],
            'name' => ['required', 'string', 'max:255'],
        ]);

        $list = ReferenceList::query()->create([
            'code' => $validated['code'],
            'name' => $validated['name'],
            'status' => 'active',
        ]);

        return ApiResponse::data([
            'code' => $list->code,
            'name' => $list->name,
        ], status: 201);
    }

    public function effectiveItems(string $code, Request $request, ReferenceListResolver $resolver): JsonResponse
    {
        $asOf = $request->query('as_of', CarbonImmutable::now()->format('Y-m-d'));

        $items = $resolver->effectiveItems($code, CarbonImmutable::parse($asOf));

        return ApiResponse::data(array_map(
            fn (ReferenceListItem $item): array => [
                'code' => $item->code,
                'label' => $item->label,
                'effective_from' => $item->effective_from->format('Y-m-d'),
                'effective_to' => $item->effective_to?->format('Y-m-d'),
                'metadata' => $item->metadata,
            ],
            $items,
        ));
    }

    public function storeItem(string $code, Request $request): JsonResponse
    {
        $list = ReferenceList::query()->where('code', $code)->firstOrFail();

        $validated = $request->validate([
            'code' => ['required', 'string', 'max:64'],
            'label' => ['required', 'string', 'max:255'],
            'effective_from' => ['required', 'date'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:effective_from'],
            'metadata' => ['nullable', 'array'],
        ]);

        $item = ReferenceListItem::query()->create([
            'reference_list_id' => $list->id,
            'code' => $validated['code'],
            'label' => $validated['label'],
            'effective_from' => $validated['effective_from'],
            'effective_to' => $validated['effective_to'] ?? null,
            'metadata' => $validated['metadata'] ?? null,
        ]);

        app(\App\Application\Audit\AuditEventRecorder::class)->record(new \App\Domain\Audit\AuditRecord('internal_user', (string) $request->user()?->id, 'reference.item.added', 'reference_list_item', (string) $item->id, $request->user()?->office_id, null, ['list' => $code, 'code' => $item->code, 'label' => $item->label], null, $request->attributes->get(\App\Http\Middleware\AssignRequestId::ATTRIBUTE)));

        return ApiResponse::data([
            'code' => $item->code,
            'label' => $item->label,
            'effective_from' => $item->effective_from->format('Y-m-d'),
        ], status: 201);
    }
}

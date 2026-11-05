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

    /**
     * Ends an item: it stops applying after the given day (default yesterday); the row stays on record.
     * Items the IRR loader put in carry their legal source and are not ended here: the law is not a setting.
     */
    public function endItem(string $code, string $itemCode, Request $request): JsonResponse
    {
        $validated = $request->validate([
            'effective_to' => ['nullable', 'date_format:Y-m-d'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);
        $list = ReferenceList::query()->where('code', $code)->firstOrFail();
        $item = ReferenceListItem::query()->where('reference_list_id', $list->id)->where('code', $itemCode)
            ->where(fn ($query) => $query->whereNull('effective_to')->orWhereDate('effective_to', '>=', CarbonImmutable::now('Asia/Manila')->toDateString()))
            ->orderByDesc('effective_from')->first();

        if ($item === null) {
            throw new \App\Support\Api\Exceptions\BusinessValidationException('ITEM_NOT_IN_FORCE', 'There is no item with this code in force to end.', ['code' => [$itemCode]]);
        }

        if (str_starts_with((string) ($item->metadata['legal_source'] ?? ''), 'IRR')) {
            throw new \App\Support\Api\Exceptions\BusinessValidationException('ITEM_FROM_LAW', 'This item comes from the IRR ('.$item->metadata['legal_source'].') and is not ended here.', ['code' => [$itemCode]]);
        }

        $to = CarbonImmutable::parse($validated['effective_to'] ?? CarbonImmutable::now('Asia/Manila')->subDay()->toDateString());

        if ($to->lt($item->effective_from->copy()->subDay())) {
            throw new \App\Support\Api\Exceptions\BusinessValidationException('END_BEFORE_START', 'The end date is before the item started ('.$item->effective_from->format('Y-m-d').').', ['effective_to' => ['Too early.']]);
        }

        $old = ['effective_to' => $item->effective_to?->format('Y-m-d')];
        \Illuminate\Support\Facades\DB::transaction(function () use ($item, $to, $old, $code, $validated, $request): void {
            $item->effective_to = $to->toDateString();
            $item->save();
            app(\App\Application\Audit\AuditEventRecorder::class)->record(new \App\Domain\Audit\AuditRecord('internal_user', (string) $request->user()?->id, 'reference.item.ended', 'reference_list_item', (string) $item->id, $request->user()?->office_id, $old, ['list' => $code, 'code' => $item->code, 'effective_to' => $to->toDateString()], $validated['reason'], $request->attributes->get(\App\Http\Middleware\AssignRequestId::ATTRIBUTE)));
        });

        return ApiResponse::data(['code' => $item->code, 'effective_to' => $to->toDateString()]);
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

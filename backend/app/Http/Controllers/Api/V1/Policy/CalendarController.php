<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Policy;

use App\Application\Policy\WorkingDayCalculator;
use App\Http\Controllers\Controller;
use App\Models\CalendarEntry;
use App\Models\WorkingCalendar;
use App\Support\Api\ApiResponse;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class CalendarController extends Controller
{
    public function show(string $code): JsonResponse
    {
        $calendar = WorkingCalendar::query()
            ->where('code', $code)
            ->with(['entries' => fn ($query) => $query->orderBy('entry_date')])
            ->firstOrFail();

        return ApiResponse::data([
            'code' => $calendar->code,
            'name' => $calendar->name,
            'status' => $calendar->status,
            'entries' => $calendar->entries->map(fn (CalendarEntry $entry): array => [
                'id' => $entry->id,
                'entry_date' => $entry->entry_date->format('Y-m-d'),
                'entry_type' => $entry->entry_type,
                'name' => $entry->name,
                'effective_from' => $entry->effective_from->format('Y-m-d'),
                'effective_to' => $entry->effective_to?->format('Y-m-d'),
            ])->all(),
        ]);
    }

    public function storeEntry(string $code, Request $request): JsonResponse
    {
        $calendar = WorkingCalendar::query()->where('code', $code)->firstOrFail();

        $validated = $request->validate([
            'entry_date' => ['required', 'date'],
            'entry_type' => ['required', 'in:holiday,working_day'],
            'name' => ['required', 'string', 'max:255'],
            'effective_from' => ['required', 'date'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:effective_from'],
        ]);

        $entry = CalendarEntry::query()->create([
            'working_calendar_id' => $calendar->id,
            'entry_date' => $validated['entry_date'],
            'entry_type' => $validated['entry_type'],
            'name' => $validated['name'],
            'effective_from' => $validated['effective_from'],
            'effective_to' => $validated['effective_to'] ?? null,
        ]);

        app(\App\Application\Audit\AuditEventRecorder::class)->record(new \App\Domain\Audit\AuditRecord('internal_user', (string) $request->user()?->id, 'calendar.entry.added', 'calendar_entry', (string) $entry->id, $request->user()?->office_id, null, ['calendar' => $code, 'entry_date' => $entry->entry_date->format('Y-m-d'), 'entry_type' => $entry->entry_type, 'name' => $entry->name], null, $request->attributes->get(\App\Http\Middleware\AssignRequestId::ATTRIBUTE)));

        return ApiResponse::data([
            'id' => $entry->id,
            'entry_date' => $entry->entry_date->format('Y-m-d'),
            'entry_type' => $entry->entry_type,
            'name' => $entry->name,
        ], status: 201);
    }

    /**
     * Withdraws an entry (a holiday declared in error or moved by a later proclamation): it no longer
     * applies to its day. The row stays on record; deadlines already computed are not recalculated.
     */
    public function withdrawEntry(string $code, string $entry, Request $request): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:500']]);
        $calendar = WorkingCalendar::query()->where('code', $code)->firstOrFail();
        $row = CalendarEntry::query()->where('working_calendar_id', $calendar->id)->whereKey($entry)->firstOrFail();
        $day = CarbonImmutable::parse($row->entry_date->format('Y-m-d'));

        if ($row->effective_to !== null && CarbonImmutable::parse($row->effective_to->format('Y-m-d'))->lt($day)) {
            throw new \App\Support\Api\Exceptions\BusinessValidationException('ENTRY_ALREADY_WITHDRAWN', 'This entry was already withdrawn.', ['entry' => [$entry]]);
        }

        $start = CarbonImmutable::parse($row->effective_from->format('Y-m-d'));
        $to = ($start->lt($day) ? $start : $day)->subDay()->toDateString();
        $old = ['effective_to' => $row->effective_to?->format('Y-m-d')];

        \Illuminate\Support\Facades\DB::transaction(function () use ($row, $to, $old, $code, $validated, $request): void {
            $row->effective_to = $to;
            $row->save();
            app(\App\Application\Audit\AuditEventRecorder::class)->record(new \App\Domain\Audit\AuditRecord('internal_user', (string) $request->user()?->id, 'calendar.entry.withdrawn', 'calendar_entry', (string) $row->id, $request->user()?->office_id, $old, ['calendar' => $code, 'entry_date' => $row->entry_date->format('Y-m-d'), 'name' => $row->name, 'effective_to' => $to], $validated['reason'], $request->attributes->get(\App\Http\Middleware\AssignRequestId::ATTRIBUTE)));
        });

        return ApiResponse::data(['id' => $row->id, 'withdrawn' => true]);
    }

    public function addWorkingDays(string $code, Request $request, WorkingDayCalculator $calculator): JsonResponse
    {
        $validated = $request->validate([
            'from' => ['required', 'date'],
            'days' => ['required', 'integer', 'min:0', 'max:365'],
        ]);

        $result = $calculator->addWorkingDays(
            $code,
            CarbonImmutable::parse($validated['from']),
            (int) $validated['days'],
        );

        return ApiResponse::data([
            'from' => $validated['from'],
            'days' => (int) $validated['days'],
            'result_date' => $result->format('Y-m-d'),
        ]);
    }
}

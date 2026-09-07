<?php

declare(strict_types=1);

namespace App\Application\Policy;

use App\Models\CalendarEntry;
use App\Models\WorkingCalendar;
use Carbon\CarbonImmutable;
use DateTimeInterface;

final class WorkingDayCalculator
{
    public function isWorkingDay(string $calendarCode, DateTimeInterface $date): bool
    {
        $day = CarbonImmutable::parse($date->format('Y-m-d'));
        $dateString = $day->toDateString();

        if ($day->isWeekend()) {
            return false;
        }

        $calendar = WorkingCalendar::query()->where('code', $calendarCode)->first();

        if ($calendar === null) {
            return true;
        }

        $holiday = CalendarEntry::query()
            ->where('working_calendar_id', $calendar->id)
            ->where('entry_type', 'holiday')
            ->whereDate('entry_date', $dateString)
            ->where('effective_from', '<=', $dateString)
            ->where(function ($query) use ($dateString): void {
                $query->whereNull('effective_to')
                    ->orWhere('effective_to', '>=', $dateString);
            })
            ->exists();

        if ($holiday) {
            return false;
        }

        $override = CalendarEntry::query()
            ->where('working_calendar_id', $calendar->id)
            ->where('entry_type', 'working_day')
            ->whereDate('entry_date', $dateString)
            ->where('effective_from', '<=', $dateString)
            ->where(function ($query) use ($dateString): void {
                $query->whereNull('effective_to')
                    ->orWhere('effective_to', '>=', $dateString);
            })
            ->exists();

        return $override || ! $day->isWeekend();
    }

    public function addWorkingDays(
        string $calendarCode,
        DateTimeInterface $start,
        int $days,
    ): CarbonImmutable {
        if ($days < 0) {
            throw new \InvalidArgumentException('Working days to add must be zero or positive.');
        }

        $current = CarbonImmutable::parse($start->format('Y-m-d'));
        $remaining = $days;

        while ($remaining > 0) {
            $current = $current->addDay();

            if ($this->isWorkingDay($calendarCode, $current)) {
                $remaining--;
            }
        }

        return $current;
    }
}

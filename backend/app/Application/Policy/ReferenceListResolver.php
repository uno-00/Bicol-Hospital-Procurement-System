<?php

declare(strict_types=1);

namespace App\Application\Policy;

use App\Models\ReferenceList;
use App\Models\ReferenceListItem;
use DateTimeInterface;

final class ReferenceListResolver
{
    /** @return list<ReferenceListItem> */
    public function effectiveItems(string $listCode, DateTimeInterface $asOf): array
    {
        $list = ReferenceList::query()->where('code', $listCode)->first();

        if ($list === null) {
            return [];
        }

        $asOfDate = $asOf->format('Y-m-d');

        return ReferenceListItem::query()
            ->where('reference_list_id', $list->id)
            ->where('effective_from', '<=', $asOfDate)
            ->where(function ($query) use ($asOfDate): void {
                $query->whereNull('effective_to')
                    ->orWhere('effective_to', '>=', $asOfDate);
            })
            ->orderBy('code')
            ->get()
            ->all();
    }
}

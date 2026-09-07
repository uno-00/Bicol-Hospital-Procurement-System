<?php

declare(strict_types=1);

namespace App\Support\Api\Pagination;

use App\Support\Api\Exceptions\BusinessValidationException;
use Illuminate\Http\Request;

final class PageSpec
{
    public const DEFAULT_PER_PAGE = 25;

    public const MAX_PER_PAGE = 100;

    public function __construct(
        public int $page,
        public int $perPage,
        public ?string $sort,
        public bool $sortDescending,
        /** @var array<string, string> */
        public array $filters,
    ) {}

    /**
     * @param  list<string>  $allowedSorts
     * @param  list<string>  $allowedFilters
     */
    public static function fromRequest(
        Request $request,
        array $allowedSorts = [],
        array $allowedFilters = [],
        string $defaultSort = 'id',
    ): self {
        $page = max(1, (int) $request->query('page', 1));
        $perPage = min(
            self::MAX_PER_PAGE,
            max(1, (int) $request->query('per_page', self::DEFAULT_PER_PAGE)),
        );

        $sortParam = $request->query('sort', $defaultSort);
        $sortDescending = false;

        if (is_string($sortParam) && str_starts_with($sortParam, '-')) {
            $sortDescending = true;
            $sortParam = substr($sortParam, 1);
        }

        if (! is_string($sortParam) || $sortParam === '') {
            throw new BusinessValidationException(
                'INVALID_SORT',
                'The sort parameter is invalid.',
                ['sort' => ['Sort must be a non-empty string.']],
            );
        }

        if ($allowedSorts !== [] && ! in_array($sortParam, $allowedSorts, true)) {
            throw new BusinessValidationException(
                'INVALID_SORT',
                'The requested sort field is not allowed.',
                ['sort' => ["Sort must be one of: ".implode(', ', $allowedSorts).'.']],
            );
        }

        $filters = [];
        $rawFilters = $request->query('filter', []);

        if (! is_array($rawFilters)) {
            throw new BusinessValidationException(
                'INVALID_FILTER',
                'Filter parameters must be an object.',
                ['filter' => ['Filter must be provided as filter[field]=value.']],
            );
        }

        foreach ($rawFilters as $field => $value) {
            if (! is_string($field)) {
                continue;
            }

            if ($allowedFilters !== [] && ! in_array($field, $allowedFilters, true)) {
                throw new BusinessValidationException(
                    'INVALID_FILTER',
                    'The requested filter field is not allowed.',
                    ['filter' => ["Filter field [{$field}] is not allowed."]],
                );
            }

            if ($value === null || $value === '') {
                continue;
            }

            if (! is_string($value) && ! is_numeric($value)) {
                throw new BusinessValidationException(
                    'INVALID_FILTER',
                    'Filter values must be scalar strings.',
                    ['filter' => ["Filter [{$field}] must be a string or number."]],
                );
            }

            $filters[$field] = (string) $value;
        }

        return new self($page, $perPage, $sortParam, $sortDescending, $filters);
    }

    /**
     * @return array<string, mixed>
     */
    public function paginationMeta(int $total, int $lastPage): array
    {
        return [
            'pagination' => [
                'page' => $this->page,
                'per_page' => $this->perPage,
                'total' => $total,
                'last_page' => $lastPage,
            ],
        ];
    }
}

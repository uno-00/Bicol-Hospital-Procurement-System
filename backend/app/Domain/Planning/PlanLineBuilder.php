<?php

declare(strict_types=1);

namespace App\Domain\Planning;

/**
 * Builds Indicative PPMP, BP202 and WFP lines from approved proposals.
 * Ported from the planning rules in frontend/src/mock/modules/planning/logic.ts
 * so the server, not the browser, decides what each plan contains.
 *
 * A proposal is passed as a plain array (see ProposalPlanData::of):
 *   id, number, office_id, office_order, title, category, fiscal_year,
 *   expense_class, expense_classes, estimated_amount, target_quarter,
 *   requires_myca, items [{expense_class, quantity, unit, amount}],
 *   year_amounts [{fiscal_year, amount}], wfp_fund_source, wfp_quarters,
 *   wfp_physical_targets.
 */
final class PlanLineBuilder
{
    public const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];

    public const FUND_SOURCES = ['GAA — Maintenance and Other Operating Expenses', 'GAA — Capital Outlay', 'Retained Hospital Income'];

    private const CLASS_SHORT = ['MOOE' => 'MOOE', 'CO' => 'Capital Outlay'];

    /**
     * The proposal's WFP fund source, unless it is the GAA fund of the other expense
     * class: a Capital Outlay line is never charged to the MOOE appropriation, nor the reverse.
     *
     * @param  array<string, mixed>  $proposal
     */
    public static function fundSourceFor(array $proposal, string $expenseClass, bool $mixed = false): string
    {
        $chosen = trim((string) ($proposal['wfp_fund_source'] ?? ''));
        $otherGaa = $expenseClass === 'MOOE' ? self::FUND_SOURCES[1] : self::FUND_SOURCES[0];

        return $mixed || $chosen === '' || $chosen === $otherGaa ? self::defaultFundSource($expenseClass) : $chosen;
    }

    public static function defaultFundSource(string $expenseClass): string
    {
        return $expenseClass === 'MOOE' ? self::FUND_SOURCES[0] : self::FUND_SOURCES[1];
    }

    /** @param  array<string, mixed>  $proposal */
    public static function fyAmount(array $proposal, ?int $fiscalYear = null): string
    {
        $fiscalYear ??= (int) $proposal['fiscal_year'];

        foreach ($proposal['year_amounts'] as $year) {
            if ((int) $year['fiscal_year'] === $fiscalYear) {
                return self::money($year['amount']);
            }
        }

        return $proposal['year_amounts'] === [] && $fiscalYear === (int) $proposal['fiscal_year']
            ? self::money($proposal['estimated_amount'])
            : '0.00';
    }

    /**
     * The fiscal-year amount split by expense class, in proportion to the
     * line items of each class.
     *
     * @param  array<string, mixed>  $proposal
     *
     * @return array{CO: string, MOOE: string}
     */
    public static function fyClassAmounts(array $proposal, ?int $fiscalYear = null): array
    {
        $total = self::fyAmount($proposal, $fiscalYear);
        $totals = self::classTotals($proposal['items']);
        $estimate = bcadd($totals['CO'], $totals['MOOE'], 2);

        if (bccomp($estimate, '0', 2) <= 0) {
            return [
                'CO' => $proposal['expense_class'] === 'CO' ? $total : '0.00',
                'MOOE' => $proposal['expense_class'] === 'MOOE' ? $total : '0.00',
            ];
        }

        if (bccomp($estimate, $total, 2) === 0) {
            return $totals;
        }

        $co = bcdiv(bcmul(self::cents($total), self::cents($totals['CO'])), self::cents($estimate), 0);

        return [
            'CO' => self::fromCents($co),
            'MOOE' => self::fromCents(bcsub(self::cents($total), $co)),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $items
     *
     * @return array{CO: string, MOOE: string}
     */
    public static function classTotals(array $items): array
    {
        $totals = ['CO' => '0.00', 'MOOE' => '0.00'];

        foreach ($items as $item) {
            $class = $item['expense_class'] === 'CO' ? 'CO' : 'MOOE';
            $totals[$class] = bcadd($totals[$class], self::money($item['amount']), 2);
        }

        return $totals;
    }

    /**
     * One PPMP line per expense class of each proposal, ordered by office then number.
     *
     * @param  list<array<string, mixed>>  $proposals
     *
     * @return list<array<string, mixed>>
     */
    public static function ppmpLines(array $proposals): array
    {
        usort($proposals, static fn (array $a, array $b): int => [$a['office_order'], $a['number']] <=> [$b['office_order'], $b['number']]);

        $lines = [];

        foreach ($proposals as $proposal) {
            foreach (self::classesOf($proposal) as $class) {
                $lines[] = self::lineFromProposal(count($lines) + 1, $proposal, $class);
            }
        }

        return $lines;
    }

    /**
     * @param  array<string, mixed>  $proposal
     *
     * @return array<string, mixed>
     */
    public static function lineFromProposal(int $lineNumber, array $proposal, string $expenseClass): array
    {
        $mixed = count(self::classesOf($proposal)) > 1;
        $items = array_values(array_filter(
            $proposal['items'],
            static fn (array $item): bool => ($item['expense_class'] ?? $proposal['expense_class']) === $expenseClass,
        ));
        $single = count($items) === 1 ? $items[0] : null;

        return [
            'line_number' => $lineNumber,
            'project_proposal_id' => $proposal['id'],
            'description' => $mixed ? $proposal['title'].' — '.self::CLASS_SHORT[$expenseClass] : $proposal['title'],
            'office_id' => $proposal['office_id'],
            'category' => $proposal['category'],
            'expense_class' => $expenseClass,
            'quantity' => $single !== null && $single['quantity'] !== null ? (string) $single['quantity'] : '1',
            'unit' => $single !== null && $single['unit'] !== null ? $single['unit'] : 'lot',
            'amount' => $mixed ? self::fyClassAmounts($proposal)[$expenseClass] : self::fyAmount($proposal),
            'schedule' => $proposal['target_quarter'],
            'requires_myca' => (bool) $proposal['requires_myca'],
            'fund_source' => self::fundSourceFor($proposal, $expenseClass, $mixed),
        ];
    }

    /**
     * BP202 and WFP lines for each PPMP line.
     *
     * @param  list<array<string, mixed>>  $ppmpLines  lines with line_number, project_proposal_id, description, office_id, category, expense_class, amount, schedule, requires_myca
     * @param  array<string, array<string, mixed>>  $proposalsById
     *
     * @return array{bp202: list<array<string, mixed>>, wfp: list<array<string, mixed>>, totals: array{mooe: string, co: string, total: string}}
     */
    public static function bp202AndWfp(array $ppmpLines, array $proposalsById, int $fiscalYear): array
    {
        $bp202 = [];
        $wfp = [];
        $totals = ['mooe' => '0.00', 'co' => '0.00'];

        foreach (array_values($ppmpLines) as $index => $line) {
            $proposal = $proposalsById[$line['project_proposal_id']] ?? null;
            $amounts = $proposal !== null && $proposal['year_amounts'] !== []
                ? array_map(static fn (array $year): array => ['fiscalYear' => (int) $year['fiscal_year'], 'amount' => self::money($year['amount'])], $proposal['year_amounts'])
                : [['fiscalYear' => $fiscalYear, 'amount' => self::money($line['amount'])]];

            $bp202[] = [
                'line_number' => $index + 1,
                'line' => $line,
                'amounts' => $amounts,
                'current_year_amount' => self::money($line['amount']),
            ];

            $planned = $proposal['wfp_quarters'] ?? [];
            $matches = count($planned) === 4 && bccomp(self::sum($planned), self::money($line['amount']), 2) === 0;

            $wfp[] = [
                'line_number' => $index + 1,
                'line' => $line,
                'quarters' => $matches
                    ? array_map(static fn ($value): string => self::money($value === '' || $value === null ? '0' : $value), $planned)
                    : self::quarterSplit(self::money($line['amount']), (string) ($line['schedule'] ?? 'Q1')),
                'total' => self::money($line['amount']),
                'physical_targets' => (string) ($proposal['wfp_physical_targets'] ?? ''),
            ];

            $key = $line['expense_class'] === 'CO' ? 'co' : 'mooe';
            $totals[$key] = bcadd($totals[$key], self::money($line['amount']), 2);
        }

        return [
            'bp202' => $bp202,
            'wfp' => $wfp,
            'totals' => ['mooe' => $totals['mooe'], 'co' => $totals['co'], 'total' => bcadd($totals['mooe'], $totals['co'], 2)],
        ];
    }

    /** @return list<string> */
    public static function quarterSplit(string $amount, string $mode): array
    {
        $cents = self::cents($amount);

        if ($mode === 'even') {
            $base = bcmul(bcdiv($cents, '400', 0), '100');
            $last = bcsub($cents, bcmul($base, '3'));

            return [self::fromCents($base), self::fromCents($base), self::fromCents($base), self::fromCents($last)];
        }

        return array_map(static fn (string $quarter): string => $quarter === $mode ? self::fromCents($cents) : '0.00', self::QUARTERS);
    }

    /**
     * Planned procurement milestones (YYYY-MM) from the target quarter.
     *
     * @return array{posting: string, opening: string, award: string, signing: string}
     */
    public static function scheduleFor(int $fiscalYear, string $quarter): array
    {
        $index = array_search($quarter, self::QUARTERS, true);
        $start = ($index === false ? 0 : $index) * 3 + 1;
        $month = static fn (int $value): string => sprintf('%d-%02d', $fiscalYear, $value);

        return ['posting' => $month($start), 'opening' => $month($start + 1), 'award' => $month($start + 2), 'signing' => $month($start + 2)];
    }

    /**
     * @param  array<string, mixed>  $proposal
     *
     * @return list<string>
     */
    private static function classesOf(array $proposal): array
    {
        $classes = $proposal['expense_classes'] ?? [];

        return $classes === [] ? [$proposal['expense_class']] : array_values($classes);
    }

    /** @param  list<string|int|float|null>  $values */
    private static function sum(array $values): string
    {
        return array_reduce($values, static fn (string $carry, $value): string => bcadd($carry, self::money($value === '' || $value === null ? '0' : $value), 2), '0.00');
    }

    private static function money(string|int|float|null $value): string
    {
        return bcadd((string) ($value ?? '0'), '0', 2);
    }

    private static function cents(string $value): string
    {
        return bcmul(self::money($value), '100', 0);
    }

    private static function fromCents(string $cents): string
    {
        return bcdiv($cents, '100', 2);
    }
}

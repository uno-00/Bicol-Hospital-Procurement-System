<?php

declare(strict_types=1);

namespace App\Application\Policy;

use App\Models\NumberingScheme;
use App\Models\NumberSequenceCounter;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\FiscalYear;
use Illuminate\Support\Facades\DB;

final class NumberGenerator
{
    public function __construct(private readonly Clock $clock) {}

    /**
     * @param  array<string, string>  $context
     */
    public function next(string $schemeCode, array $context = []): string
    {
        return DB::transaction(function () use ($schemeCode, $context): string {
            $scheme = NumberingScheme::query()
                ->where('code', $schemeCode)
                ->where('status', 'active')
                ->first();

            if ($scheme === null) {
                throw new BusinessValidationException(
                    'NUMBERING_SCHEME_NOT_FOUND',
                    'The requested numbering scheme does not exist.',
                    ['scheme' => ['Unknown numbering scheme.']],
                );
            }

            $scopeKey = $this->scopeKey($scheme, $context);

            $counter = NumberSequenceCounter::query()->firstOrCreate(
                [
                    'numbering_scheme_id' => $scheme->id,
                    'scope_key' => $scopeKey,
                ],
                ['current_value' => 0],
            );

            $counter = NumberSequenceCounter::query()
                ->whereKey($counter->id)
                ->lockForUpdate()
                ->firstOrFail();

            $counter->current_value = (int) $counter->current_value + 1;
            $counter->save();

            return $this->formatNumber($scheme, (int) $counter->current_value, $context);
        });
    }

    /** @param  array<string, string>  $context */
    private function scopeKey(NumberingScheme $scheme, array $context): string
    {
        return match ($scheme->reset_period) {
            'fiscal_year' => (string) ($context['fiscal_year'] ?? (new FiscalYear((int) $this->clock->now()->format('Y')))->year),
            'office' => $context['office_id'] ?? 'default',
            'none' => 'global',
            default => 'global',
        };
    }

    /** @param  array<string, string>  $context */
    private function formatNumber(NumberingScheme $scheme, int $sequence, array $context): string
    {
        $config = $scheme->config ?? [];
        $replacements = [
            '{prefix}' => (string) ($config['prefix'] ?? $scheme->code),
            '{fiscal_year}' => (string) ($context['fiscal_year'] ?? $this->clock->now()->format('Y')),
            '{office_code}' => (string) ($context['office_code'] ?? ''),
            // The month the number is issued, in Manila time (COA GAM Appendix 60 numbers PRs 0000-00-0000).
            '{month}' => \Carbon\CarbonImmutable::instance($this->clock->now())->setTimezone('Asia/Manila')->format('m'),
        ];

        $formatted = strtr($scheme->format_template, $replacements);

        return (string) preg_replace_callback(
            '/\{sequence(?::(\d+))?\}/',
            static fn (array $matches): string => str_pad(
                (string) $sequence,
                isset($matches[1]) ? (int) $matches[1] : 1,
                '0',
                STR_PAD_LEFT,
            ),
            $formatted,
        );
    }
}

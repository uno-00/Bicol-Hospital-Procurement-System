<?php

declare(strict_types=1);

namespace App\Application\Policy;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningPolicyReader;
use App\Domain\Audit\AuditRecord;
use App\Models\LegalPolicy;
use App\Models\LegalRule;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * The decisions the law leaves to BRHMC, as settings an administrator records from BRHMC's instruction
 * (an office order, a memo) instead of fixed values: how approvals
 * count as signatures, which performance security forms are accepted, the contract signing order and
 * the supplier rating method. Each change is a new, audited policy version with its basis and start
 * date; nothing is overwritten. Rules the IRR fixes are not settings and cannot be changed here.
 */
final class BrhmcSettingsService
{
    /** @var array<string, array{title: string, help: string}> */
    public const SETTINGS = [
        'platform.signature_method' => ['title' => 'How approvals count as signatures', 'help' => 'Wet: BPMS records the approval and the printed form is signed on paper. Electronic: the recorded approval is the electronic signature, under RA 8792 and COA Circular 2021-006.'],
        'contract.performance_security_forms' => ['title' => 'Performance security forms accepted', 'help' => 'IRR Sec. 68.4 lets the Procuring Entity choose the forms; the minimum rates stay as the IRR sets them. A Performance Securing Declaration is only for the sectors of Sec. 76 (Sec. 68.2).'],
        'contract.signature_ladder' => ['title' => 'Contract signing order', 'help' => 'Who signs the contract and in what order. The HoPE signs for BRHMC (IRR Sec. 66); the supplier signs for itself.'],
        'contract.closeout_checklist' => ['title' => 'Close-out checklist', 'help' => 'What is confirmed before a contract is closed. The default comes from the IRR: final acceptance, the Sec. 90.1 warranty security, and release of the performance security only after the Certificate of Final Acceptance (Sec. 68.6).'],
        'contract.performance_rating' => ['title' => 'Supplier performance rating', 'help' => 'The criteria and the top of the scale. No national method exists for Goods; BRHMC decides it.'],
    ];

    private const SECURITY_FORMS = ['cash', 'bank', 'surety', 'declaration'];

    private const SIGNERS = ['supplier', 'end_user_head', 'hope'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly PolicyVersionService $versions,
        private readonly PlanningPolicyReader $policies,
        private readonly AuditEventRecorder $audit,
    ) {}

    /** @return list<array<string, mixed>> each setting with its value in force and its source */
    public function all(): array
    {
        return array_map(function (string $code): array {
            $version = $this->policies->activeVersion($code);

            return [
                'code' => $code,
                'title' => self::SETTINGS[$code]['title'],
                'help' => self::SETTINGS[$code]['help'],
                'value' => $version === null ? null : $this->policies->rules($version),
                'source' => $version?->legal_source,
                'effectiveFrom' => $version?->effective_from?->format('Y-m-d'),
            ];
        }, array_keys(self::SETTINGS));
    }

    /** @param  array<string, mixed>  $value */
    public function set(string $code, array $value, string $basis, string $effectiveFrom, User $actor, ?string $requestId): void
    {
        $this->authorization->authorize($actor, 'policy.version.activate', null, 'policy');

        if (! isset(self::SETTINGS[$code])) {
            throw new BusinessValidationException('SETTING_UNKNOWN', 'This is not a BRHMC setting. Rules fixed by the IRR are not changed here.', ['code' => array_keys(self::SETTINGS)]);
        }

        if (trim($basis) === '') {
            throw new BusinessValidationException('BASIS_REQUIRED', 'Give the BRHMC instruction this rests on (office order, memo, BAC resolution).', ['basis' => ['Required.']]);
        }

        $rules = $this->validate($code, $value);

        DB::transaction(function () use ($code, $rules, $basis, $effectiveFrom, $actor, $requestId): void {
            $policy = LegalPolicy::query()->firstOrCreate(['code' => $code], ['title' => self::SETTINGS[$code]['title'], 'status' => 'active']);
            $version = $this->versions->createDraftVersion($policy, 'BRHMC decision: '.trim($basis), null, $actor, $requestId);

            foreach ($rules as $parameter => $ruleValue) {
                LegalRule::query()->create(['legal_policy_version_id' => $version->id, 'parameter' => $parameter, 'value' => $ruleValue]);
            }

            $this->audit->record(new AuditRecord('internal_user', (string) $actor->id, 'policy.setting.changed', 'legal_policy', (string) $policy->id, $actor->office_id, null, ['code' => $code, 'value' => $rules, 'basis' => trim($basis)], null, $requestId));
            $version = $version->refresh();
            $this->versions->activate($version, CarbonImmutable::parse($effectiveFrom), $actor, $requestId, '"'.$version->record_version.'"');
        });
    }

    /**
     * @param  array<string, mixed>  $value
     * @return array<string, mixed>
     */
    private function validate(string $code, array $value): array
    {
        $fail = static fn (string $message) => throw new BusinessValidationException('SETTING_INVALID', $message, ['value' => [$message]]);

        return match ($code) {
            'platform.signature_method' => in_array($value['method'] ?? null, ['wet', 'electronic'], true) ? ['method' => $value['method']] : $fail('Choose wet or electronic.'),
            'contract.performance_security_forms' => (function () use ($value, $fail): array {
                $forms = array_values(array_unique(array_intersect((array) ($value['forms'] ?? []), self::SECURITY_FORMS)));

                return $forms === [] || array_diff($forms, ['declaration']) === [] ? $fail('Accept at least one of cash, bank instrument or surety bond.') : ['forms' => $forms];
            })(),
            'contract.signature_ladder' => (function () use ($value, $fail): array {
                $steps = array_values((array) ($value['steps'] ?? []));

                if ($steps === [] || array_diff($steps, self::SIGNERS) !== [] || count($steps) !== count(array_unique($steps)) || ! in_array('hope', $steps, true) || ! in_array('supplier', $steps, true)) {
                    $fail('The order lists the supplier and the HoPE (and optionally the end-user head), each once.');
                }

                return ['steps' => $steps];
            })(),
            'contract.closeout_checklist' => (function () use ($value, $fail): array {
                $items = [];

                foreach ((array) ($value['items'] ?? []) as $code => $label) {
                    $code = strtolower(trim((string) $code));
                    $label = trim((string) $label);

                    if (preg_match('/^[a-z][a-z0-9_]{1,63}$/', $code) !== 1 || $label === '') {
                        $fail('Each item needs a short code (letters, digits, underscores) and a description.');
                    }

                    $items[$code] = $label;
                }

                if ($items === [] || count($items) > 15) {
                    $fail('List one to fifteen items.');
                }

                return ['items' => $items];
            })(),
            'contract.performance_rating' => (function () use ($value, $fail): array {
                $criteria = array_values(array_filter(array_map(static fn ($c): string => strtolower(trim((string) $c)), (array) ($value['criteria'] ?? [])), static fn (string $c): bool => $c !== ''));
                $max = (int) ($value['scale_max'] ?? 0);

                if ($criteria === [] || count($criteria) > 8 || $max < 3 || $max > 10) {
                    $fail('List one to eight criteria and a scale from 3 to 10.');
                }

                return ['criteria' => $criteria, 'scale_max' => $max];
            })(),
        };
    }
}

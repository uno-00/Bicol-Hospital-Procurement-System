<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Bidding\BidOpeningService;
use App\Application\Policy\PolicyVersionService;
use App\Domain\Audit\AuditRecord;
use App\Domain\Policy\PolicyVersionStatus;
use App\Infrastructure\Workflow\Gates\EpaRuleGate;
use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use App\Models\LegalRule;
use App\Models\ReferenceList;
use App\Models\ReferenceListItem;
use App\Models\User;
use App\Support\Clock;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Loads the rules the IRR of RA No. 12009 fixes itself, each as an audited policy version or
 * reference list entry that names its section (AGENTS.md rule 8). They replace the matching
 * "test entry" stand-ins: an active version from another source is superseded, never edited.
 * Running it again changes nothing once the IRR versions are active.
 *
 * Only values the IRR states are loaded. Rules the IRR leaves to the hospital stay with BRHMC.
 */
final class LoadIrrRulesCommand extends Command
{
    protected $signature = 'bpms:load-irr-rules
        {--actor= : Email of the staff account recorded as loading the rules}
        {--effective-from= : First day the rules apply (YYYY-MM-DD, default today)}';

    protected $description = 'Load the rules fixed by the IRR of RA No. 12009 (procurement modes, BAC quorum, opening video, EPA).';

    private const IRR = 'IRR of RA No. 12009';

    /** IRR Sec. 26.1 a) to k), in the order the IRR lists them. */
    private const MODES = [
        'competitive_bidding' => 'Competitive Bidding',
        'limited_source_bidding' => 'Limited Source Bidding',
        'competitive_dialogue' => 'Competitive Dialogue',
        'unsolicited_offer_bid_matching' => 'Unsolicited Offer with Bid Matching',
        'direct_contracting' => 'Direct Contracting',
        'direct_acquisition' => 'Direct Acquisition',
        'repeat_order' => 'Repeat Order',
        'small_value_procurement' => 'Small Value Procurement',
        'negotiated_procurement' => 'Negotiated Procurement',
        'direct_sales' => 'Direct Sales',
        'direct_procurement_sti' => 'Direct Procurement for Science, Technology and Innovation',
    ];

    public function handle(PolicyVersionService $versions, AuditEventRecorder $audit, Clock $clock): int
    {
        $actor = User::query()->where('email', (string) $this->option('actor'))->first();

        if ($actor === null) {
            $this->error('Give the staff account that loads the rules: --actor=<email>.');

            return self::FAILURE;
        }

        $from = CarbonImmutable::parse((string) ($this->option('effective-from') ?: $clock->now()->format('Y-m-d')))->startOfDay();

        DB::transaction(function () use ($versions, $audit, $actor, $from): void {
            $this->policy($versions, $audit, $actor, $from, EpaRuleGate::POLICY_CODE, 'Sec. 12.2 and 12.4', [
                'basis' => EpaRuleGate::IRR_BASIS,
            ]);
            $this->policy($versions, $audit, $actor, $from, BidOpeningService::QUORUM_POLICY, 'Sec. 42.2 (quorum) and 43.2 (absent observers do not nullify)', [
                'basis' => BidOpeningService::QUORUM_MAJORITY,
                'require_presiding' => true,
            ]);
            $this->policy($versions, $audit, $actor, $from, BidOpeningService::VIDEO_POLICY, 'Sec. 38.1 and 38.3', [
                'mandatory_above' => ['goods' => '10000000.00', 'infrastructure' => '20000000.00', 'consulting' => '5000000.00'],
                'modes' => ['competitive_bidding'],
            ]);
            $this->modes($audit, $actor, $from);
        });

        $this->info('IRR rules in force from '.$from->toDateString().'.');

        return self::SUCCESS;
    }

    /** @param array<string, mixed> $rules */
    private function policy(PolicyVersionService $versions, AuditEventRecorder $audit, User $actor, CarbonImmutable $from, string $code, string $section, array $rules): void
    {
        $source = self::IRR.', '.$section;
        $policy = LegalPolicy::query()->firstOrCreate(['code' => $code], ['title' => $code, 'status' => 'active']);
        $active = LegalPolicyVersion::query()->where('legal_policy_id', $policy->id)->where('status', PolicyVersionStatus::Active)->first();

        if ($active !== null && $active->legal_source === $source) {
            $this->line("  policy {$code}: already in force");

            return;
        }

        $version = $versions->createDraftVersion($policy, $source, $section, $actor, null);

        foreach ($rules as $parameter => $value) {
            $rule = LegalRule::query()->create(['legal_policy_version_id' => $version->id, 'parameter' => $parameter, 'value' => $value]);
            $audit->record(new AuditRecord('internal_user', (string) $actor->id, 'policy.rule.upserted', 'legal_rule', (string) $rule->id, $actor->office_id, null, ['policy_version_id' => $version->id, 'parameter' => $parameter, 'value' => $value]));
        }

        $version = $version->refresh();
        $versions->activate($version, $from, $actor, null, '"'.$version->record_version.'"');
        $this->line("  policy {$code}: ".($active === null ? 'in force' : 'replaces "'.$active->legal_source.'"'));
    }

    private function modes(AuditEventRecorder $audit, User $actor, CarbonImmutable $from): void
    {
        $source = self::IRR.', Sec. 26.1';
        $list = ReferenceList::query()->firstOrCreate(['code' => 'procurement.modes'], ['name' => 'Modes of procurement', 'status' => 'active']);
        $open = ReferenceListItem::query()->where('reference_list_id', $list->id)->whereNull('effective_to')->get();

        // Entries from another source (the "test entry" stand-ins) end the day before the IRR list starts.
        foreach ($open as $item) {
            if (($item->metadata['legal_source'] ?? null) !== $source && $item->effective_from->lt($from)) {
                $item->effective_to = $from->subDay()->toDateString();
                $item->save();
                $audit->record(new AuditRecord('internal_user', (string) $actor->id, 'reference.item.ended', 'reference_list_item', (string) $item->id, $actor->office_id, ['code' => $item->code, 'label' => $item->label], ['effective_to' => $item->effective_to->format('Y-m-d')], 'Replaced by '.$source));
            }
        }

        foreach (self::MODES as $code => $label) {
            $current = $open->first(fn (ReferenceListItem $item): bool => $item->code === $code && ($item->metadata['legal_source'] ?? null) === $source);

            if ($current !== null) {
                continue;
            }

            $item = ReferenceListItem::query()->create(['reference_list_id' => $list->id, 'code' => $code, 'label' => $label, 'effective_from' => $from->toDateString(), 'metadata' => ['legal_source' => $source]]);
            $audit->record(new AuditRecord('internal_user', (string) $actor->id, 'reference.item.added', 'reference_list_item', (string) $item->id, $actor->office_id, null, ['list' => 'procurement.modes', 'code' => $code, 'label' => $label, 'legal_source' => $source]));
        }

        $this->line('  list procurement.modes: the 11 modes of Sec. 26.1');
    }
}

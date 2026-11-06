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

    protected $description = 'Load the rules fixed by the IRR of RA No. 12009 (modes, quorum, video, EPA, performance security, variations, protests, checklists).';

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

    /** The checklists the IRR spells out, by reference list: name, section, items. */
    private const LISTS = [
        'bidding.completeness_items' => ['First and second bid envelopes (Goods)', 'Sec. 54.2(a) and 54.4', [
            'philgeps_platinum' => 'PhilGEPS Certificate of Registration (Platinum Membership)',
            'ongoing_contracts' => 'Statement of all ongoing government and private contracts',
            'slcc' => 'Statement of the Single Largest Completed Contract (SLCC)',
            'nfcc' => 'NFCC computation or committed Line of Credit',
            'jva' => 'Joint Venture Agreement or notarized statement, if applicable',
            'bid_security' => 'Bid security in the prescribed form, amount and validity period',
            'technical_specifications' => 'Technical Specifications',
            'omnibus_sworn_statement' => 'Omnibus Sworn Statement (Sec. 54.3)',
            'foreign_reciprocity' => 'Foreign bidders: certification of reciprocal rights, if applicable',
            'financial_documents' => 'Second envelope: financial documents as specified in the PBDs (Sec. 54.4)',
        ]],
        'bidding.postqual_items' => ['Post-qualification', 'Sec. 63.2 and 63.3', [
            'eligibility_documents' => 'Eligibility documents supporting the PhilGEPS Certificate of Registration (Platinum Membership), submitted within 5 calendar days of notice',
            'tax_returns' => 'Latest income and business tax returns, not earlier than two quarters before bid submission',
            'licenses_permits' => 'Other licenses and permits required by law and stated in the Bidding Documents',
            'legal_requirements' => 'Legal requirements verified, and the bidder is not blacklisted (Sec. 63.3(a))',
            'technical_requirements' => 'Technical requirements verified (Sec. 63.3(b))',
            'financial_requirements' => 'Financial requirements and bid price verified (Sec. 63.3(c))',
        ]],
        'award.conflict_check_items' => ['Conflict of interest and beneficial ownership', 'Sec. 81.1 and 82', [
            'no_relation' => 'No relation up to the third civil degree to the HoPE, BAC, TWG, BAC Secretariat, PMO head, end-user or consultants (Sec. 81.1)',
            'beneficial_ownership' => 'Beneficial ownership declared (Sec. 82)',
        ]],
        'supplier.required_documents' => ['Supplier registration documents', 'Sec. 20 and 54.2(a)(i)', [
            'philgeps_platinum' => 'PhilGEPS Certificate of Registration (Platinum Membership)',
        ]],
    ];

    public function handle(PolicyVersionService $versions, AuditEventRecorder $audit, Clock $clock): int
    {
        $actor = User::query()->where('email', (string) $this->option('actor'))->first();

        if ($actor === null) {
            $this->error('Give the staff account that loads the rules: --actor=<email>.');

            return self::FAILURE;
        }

        $from = CarbonImmutable::parse((string) ($this->option('effective-from') ?: CarbonImmutable::instance($clock->now())->setTimezone('Asia/Manila')->format('Y-m-d')))->startOfDay();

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
            // Sec. 68.4: the minimum percentage of the total contract price, by form and kind of procurement.
            $this->policy($versions, $audit, $actor, $from, 'contract.performance_security', 'Sec. 68.4', [
                'rates' => [
                    'cash' => ['goods' => '5', 'consulting' => '5', 'infrastructure' => '10'],
                    'bank' => ['goods' => '5', 'consulting' => '5', 'infrastructure' => '10'],
                    'surety' => ['goods' => '30', 'consulting' => '30', 'infrastructure' => '30'],
                ],
            ]);
            // Sec. 71.1.1 (Goods) and 71.2.1 (Infrastructure): increases up to 10% of the original price; the HoPE may approve up to 20%.
            $this->policy($versions, $audit, $actor, $from, 'contract.variation_limit', 'Sec. 71.1.1 and 71.2.1', [
                'base_percent' => '10',
                'hope_max_percent' => '20',
                'applies_to' => ['goods', 'infrastructure'],
            ]);
            // Sec. 83.1, 83.2 and 84.1, in calendar days.
            $this->policy($versions, $audit, $actor, $from, 'bidding.protest_periods', 'Sec. 83.1, 83.2 and 84.1', [
                'reconsideration_filing_days' => 3,
                'reconsideration_decision_days' => 7,
                'protest_filing_days' => 7,
                'protest_decision_days' => 7,
            ]);
            // Sec. 50.3, 51.1, 51.2 and 54.5, in calendar days; amounts in pesos.
            $this->policy($versions, $audit, $actor, $from, 'procurement.calendar_periods', 'Sec. 50.3, 51, 54.5, 57.1, 63.2, 63.8, 66 and 67', [
                'posting_days_competitive' => 7,
                'posting_days_short' => 3,
                'svp_posting_above' => '200000.00',
                'prebid_from_abc' => '3000000.00',
                'prebid_days_before_deadline' => 12,
                'prebid_days_after_posting' => 7,
                'max_bid_days_goods' => 45,
                'max_bid_days_infrastructure' => 50,
                'max_bid_days_infrastructure_above_50m' => 65,
                'max_bid_days_consulting' => 75,
                'clarification_days_before_deadline' => 10,
                'bulletin_days_before_deadline' => 7,
                'bid_validity_days' => 120,
                'postqual_submission_days' => 5,
                'postqual_days' => 12,
                'notify_bidders_days' => 3,
                'hope_action_days' => 10,
                'contract_signing_days' => 10,
                'opening_to_award_days' => 60,
            ]);
            // Sec. 90.1: the warranty for Goods and its retention money or special bank guarantee.
            $this->policy($versions, $audit, $actor, $from, 'contract.warranty', 'Sec. 90.1', [
                'expendable_months' => 3,
                'non_expendable_months' => 12,
                'retention_min_percent' => '1',
                'retention_max_percent' => '5',
                'retention_default_percent' => '1',
            ]);
            // The DBM budget call asks agencies to rank every proposal, no two with the same rank. Not IRR text:
            // its source says so. The HoPE's selection after the ranking is recorded with reasons (Phase 1).
            $this->policy($versions, $audit, $actor, $from, 'planning.ranking_method', null, [
                'ties_allowed' => false,
                'score_required' => false,
                'hope_may_deviate_from_order' => false,
            ], 'DBM budget call (National Budget Memorandum): prioritization or ranking of programs/projects, no two with the same rank');
            // Sec. 56.2: the minimum bid security, as a percentage of the ABC; a Bid Securing Declaration is also allowed.
            $this->policy($versions, $audit, $actor, $from, 'bidding.bid_security', 'Sec. 56.2', [
                'rates' => ['cash' => '2', 'bank' => '5', 'surety' => '5'],
            ]);
            // Sec. 83.2: the non-refundable protest fee by ABC range (upper bound in pesos; a percentage or a fixed amount).
            $this->policy($versions, $audit, $actor, $from, 'bidding.protest_fee', 'Sec. 83.2', [
                'schedule' => [
                    ['up_to' => '50000000.00', 'percent' => '0.75'],
                    ['up_to' => '100000000.00', 'amount' => '500000.00'],
                    ['up_to' => '500000000.00', 'percent' => '0.5'],
                    ['up_to' => '1000000000.00', 'amount' => '2500000.00'],
                    ['up_to' => '2000000000.00', 'percent' => '0.25'],
                    ['up_to' => null, 'amount' => '5000000.00'],
                ],
            ]);
            // Sec. 49.2: the BAC chooses the award criterion of each project at the pre-procurement conference;
            // LCRB for Goods and Infrastructure decided on eligibility, responsiveness and the lowest price.
            $this->policy($versions, $audit, $actor, $from, 'bidding.evaluation_method', 'Sec. 49.2, 58.2 and 63', [
                'award_criteria' => ['LCRB', 'MEARB', 'MARB', 'HRRB'],
                'chosen_by' => 'bac_at_pre_procurement_conference',
                'ranking' => 'responsive_bids_only',
            ]);

            // Starting values for the choices the law leaves to BRHMC (Administration → BRHMC settings), so
            // nothing waits on an answer. Loaded only where nothing is set yet: a BRHMC decision is never replaced.
            $this->startingValue($versions, $audit, $actor, $from, 'platform.signature_method', ['method' => 'wet'], 'BPMS starting value: approvals recorded in BPMS, printed forms signed on paper; change in BRHMC settings');
            $this->startingValue($versions, $audit, $actor, $from, 'contract.performance_security_forms', ['forms' => ['cash', 'bank', 'surety']], 'IRR of RA No. 12009, Sec. 68.4: every form the IRR allows; change in BRHMC settings');
            $this->startingValue($versions, $audit, $actor, $from, 'contract.signature_ladder', ['steps' => ['supplier', 'hope']], 'IRR of RA No. 12009, Sec. 66 and the PBD Contract Form: the supplier, then the HoPE; change in BRHMC settings');
            $this->startingValue($versions, $audit, $actor, $from, 'contract.performance_rating', ['criteria' => ['quality', 'timeliness', 'compliance'], 'scale_max' => 5], 'BPMS starting value (no national rating method for Goods; common government practice): quality, timeliness, compliance, 1 to 5; change in BRHMC settings');
            $this->startingValue($versions, $audit, $actor, $from, 'contract.closeout_checklist', ['items' => [
                'final_acceptance' => 'All deliveries inspected and accepted; Certificate of Final Acceptance issued',
                'warranty_security' => 'Warranty security in place: retention money or special bank guarantee of 1% to 5% (IRR Sec. 90.1; Goods)',
                'performance_security' => 'Performance security released only after the Certificate of Final Acceptance, with no claims filed against it (IRR Sec. 68.6)',
            ]], 'IRR of RA No. 12009, Sec. 68.6 and 90.1; change in BRHMC settings');

            $this->list($audit, $actor, $from, 'procurement.modes', 'Modes of procurement', 'Sec. 26.1', self::MODES);

            foreach (self::LISTS as $code => [$name, $section, $items]) {
                $this->list($audit, $actor, $from, $code, $name, $section, $items);
            }
        });

        $this->info('IRR rules in force from '.$from->toDateString().'.');

        return self::SUCCESS;
    }

    /**
     * A starting value for a BRHMC setting: loaded only when the setting has no version in force, so a
     * value BRHMC set (or a test stand-in) is never replaced.
     *
     * @param  array<string, mixed>  $rules
     */
    private function startingValue(PolicyVersionService $versions, AuditEventRecorder $audit, User $actor, CarbonImmutable $from, string $code, array $rules, string $source): void
    {
        $policy = LegalPolicy::query()->where('code', $code)->first();

        if ($policy !== null && LegalPolicyVersion::query()->where('legal_policy_id', $policy->id)->where('status', PolicyVersionStatus::Active)->exists()) {
            $this->line("  setting {$code}: already set");

            return;
        }

        $this->policy($versions, $audit, $actor, $from, $code, null, $rules, $source);
    }

    /** @param array<string, mixed> $rules */
    private function policy(PolicyVersionService $versions, AuditEventRecorder $audit, User $actor, CarbonImmutable $from, string $code, ?string $section, array $rules, ?string $otherSource = null): void
    {
        $source = $otherSource ?? self::IRR.', '.$section;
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

    /** @param array<string, string> $items */
    private function list(AuditEventRecorder $audit, User $actor, CarbonImmutable $from, string $listCode, string $name, string $section, array $items): void
    {
        $source = self::IRR.', '.$section;
        $list = ReferenceList::query()->firstOrCreate(['code' => $listCode], ['name' => $name, 'status' => 'active']);
        $open = ReferenceListItem::query()->where('reference_list_id', $list->id)->whereNull('effective_to')->get();

        // Entries from another source (the "test entry" stand-ins) end the day before the IRR list starts.
        foreach ($open as $item) {
            if (($item->metadata['legal_source'] ?? null) !== $source && $item->effective_from->lt($from)) {
                $item->effective_to = $from->subDay()->toDateString();
                $item->save();
                $audit->record(new AuditRecord('internal_user', (string) $actor->id, 'reference.item.ended', 'reference_list_item', (string) $item->id, $actor->office_id, ['code' => $item->code, 'label' => $item->label], ['effective_to' => $item->effective_to->format('Y-m-d')], 'Replaced by '.$source));
            }
        }

        foreach ($items as $code => $label) {
            $current = $open->first(fn (ReferenceListItem $item): bool => $item->code === $code && ($item->metadata['legal_source'] ?? null) === $source);

            if ($current !== null) {
                continue;
            }

            $item = ReferenceListItem::query()->create(['reference_list_id' => $list->id, 'code' => $code, 'label' => $label, 'effective_from' => $from->toDateString(), 'metadata' => ['legal_source' => $source]]);
            $audit->record(new AuditRecord('internal_user', (string) $actor->id, 'reference.item.added', 'reference_list_item', (string) $item->id, $actor->office_id, null, ['list' => $listCode, 'code' => $code, 'label' => $label, 'legal_source' => $source]));
        }

        $this->line("  list {$listCode}: ".count($items).' items, '.$section);
    }
}

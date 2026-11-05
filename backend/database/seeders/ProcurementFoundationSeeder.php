<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domain\Procurement\ProcurementPermissions;
use App\Models\Module;
use App\Models\NotificationEventMapping;
use App\Models\NotificationTemplate;
use App\Models\NumberingScheme;
use App\Models\Permission;
use App\Models\WorkflowDefinition;
use Illuminate\Database\Seeder;

/**
 * Phase 2.5 and Phase 3: permissions, modules, numbering and workflows.
 * Runs before PlanningFoundationSeeder, which assigns the role bundles.
 *
 * Gates whose rule BRHMC has not decided block until the matching policy is
 * activated: opening quorum and observers (open item 7), opening video
 * (open item 6), the evaluation method (FR-BID-007), EPA (open item 1).
 */
final class ProcurementFoundationSeeder extends Seeder
{
    private const CANCELLABLE = ['caf_issued', 'method_pending', 'method_approved', 'preparation', 'posted', 'receiving', 'opened', 'evaluating', 'post_qualifying', 'recommended'];

    private const FAILABLE = ['receiving', 'opened', 'evaluating', 'post_qualifying'];

    public function run(): void
    {
        foreach ([...ProcurementPermissions::definitions(), ...\App\Domain\Reporting\ReportingPermissions::definitions()] as $definition) {
            Permission::query()->updateOrCreate(
                ['code' => $definition['code']],
                [
                    'name' => $definition['name'],
                    'requires_step_up' => $definition['requires_step_up'] ?? false,
                    'forbidden_for_platform_admin' => $definition['forbidden_for_platform_admin'] ?? false,
                ],
            );
        }

        foreach ([
            'procurement' => 'Procurement Activity',
            'bidding' => 'Bidding and Evaluation',
            'contract' => 'Contract and Post-Award',
            'supplier' => 'Supplier Management',
            'bac' => 'BAC and TWG',
            'myca' => 'Multi-Year Contractual Authority',
            'reporting' => 'Reports and Dashboards',
        ] as $code => $name) {
            Module::query()->updateOrCreate(['code' => $code], ['name' => $name, 'is_enabled' => true]);
        }

        foreach ([
            'supplier.registration' => ['Supplier Registration Number', 'SUP'],
            'myca.request' => ['MYCA Request Number', 'MYCA'],
            'procurement.pr' => ['Purchase Request Number', 'PR'],
            'budget.caf' => ['CAF Number', 'CAF'],
            'procurement.activity' => ['Procurement Reference Number', 'PB'],
            'bidding.receipt' => ['Bid Receipt Number', 'BR'],
            'bidding.abstract' => ['Abstract of Bids Number', 'ABS'],
            'bidding.protest' => ['Protest Reference Number', 'MR'],
            'award.noa' => ['Notice of Award Number', 'NOA'],
            'contract.record' => ['Contract Number', 'CON'],
            'contract.ntp' => ['Notice to Proceed Number', 'NTP'],
            'bac.meeting' => ['BAC Meeting Number', 'BACM'],
            'bac.resolution' => ['BAC Resolution Number', 'BACR'],
        ] as $code => [$name, $prefix]) {
            NumberingScheme::query()->updateOrCreate(
                ['code' => $code],
                // COA GAM Appendix 60 numbers a PR 0000-00-0000: serial number (one series each year), month, year.
                ['name' => $name, 'format_template' => $code === 'procurement.pr' ? '{sequence:4}-{month}-{fiscal_year}' : '{prefix}-{fiscal_year}-{sequence:4}', 'scope' => 'agency', 'reset_period' => 'fiscal_year', 'config' => ['prefix' => $prefix], 'status' => 'active'],
            );
        }

        $prGates = ['procurement.pr.lineage', 'procurement.pr.within_plan', 'procurement.pr.myca'];

        $this->workflow('procurement.pr', 'Purchase Request', 'procurement', 'draft', [
            ['code' => 'submit', 'from' => 'draft', 'to' => 'submitted', 'permission' => 'procurement.pr.submit', 'gates' => $prGates, 'assignment_role' => 'division_head'],
            ['code' => 'submit', 'from' => 'returned', 'to' => 'submitted', 'permission' => 'procurement.pr.submit', 'gates' => $prGates, 'assignment_role' => 'division_head'],
            ['code' => 'endorse', 'from' => 'submitted', 'to' => 'endorsed', 'permission' => 'procurement.pr.review', 'forbids_same_actor_after' => ['submit'], 'assignment_role' => 'procurement_officer'],
            ['code' => 'return', 'from' => 'submitted', 'to' => 'returned', 'permission' => 'procurement.pr.return', 'reason_required' => true],
            ['code' => 'return', 'from' => 'endorsed', 'to' => 'returned', 'permission' => 'procurement.pr.return', 'reason_required' => true],
            ['code' => 'approve', 'from' => 'endorsed', 'to' => 'approved', 'permission' => 'procurement.pr.approve', 'gates' => $prGates, 'forbids_same_actor_after' => ['submit', 'endorse'], 'assignment_role' => 'budget_officer'],
            ['code' => 'reject', 'from' => 'endorsed', 'to' => 'rejected', 'permission' => 'procurement.pr.reject', 'reason_required' => true],
        ]);

        $noProtest = 'bidding.no_open_protest';
        $activity = [
            ['code' => 'request_mode', 'from' => 'caf_issued', 'to' => 'method_pending', 'permission' => 'procurement.mode.request', 'gates' => ['procurement.activity.caf_valid'], 'assignment_role' => 'bac_chair'],
            ['code' => 'approve_mode', 'from' => 'method_pending', 'to' => 'method_approved', 'permission' => 'procurement.mode.approve', 'gates' => ['procurement.mode.decision_recorded'], 'assignment_role' => 'bac_secretariat'],
            ['code' => 'return_mode', 'from' => 'method_pending', 'to' => 'caf_issued', 'permission' => 'procurement.mode.approve', 'reason_required' => true],
            ['code' => 'open', 'from' => 'method_approved', 'to' => 'preparation', 'permission' => 'procurement.activity.open', 'gates' => ['procurement.activity.caf_valid', 'procurement.activity.myca']],
            ['code' => 'post', 'from' => 'preparation', 'to' => 'posted', 'permission' => 'procurement.posting.publish', 'gates' => ['procurement.activity.calendar_set', 'procurement.activity.posting_recorded']],
            ['code' => 'open_intake', 'from' => 'posted', 'to' => 'receiving', 'permission' => 'bidding.opportunity.manage', 'gates' => ['bidding.key_custody']],
            ['code' => 'open_bids', 'from' => 'receiving', 'to' => 'opened', 'permission' => 'bidding.opening.execute', 'gates' => ['bidding.intake_closed', 'bidding.opening.quorum', 'bidding.opening.video', 'bidding.key_custody']],
            ['code' => 'start_evaluation', 'from' => 'opened', 'to' => 'evaluating', 'permission' => 'bidding.completeness.record'],
            ['code' => 'rank', 'from' => 'evaluating', 'to' => 'post_qualifying', 'permission' => 'bidding.ranking.record', 'gates' => ['bidding.ranking.ready']],
            ['code' => 'recommend', 'from' => 'post_qualifying', 'to' => 'recommended', 'permission' => 'award.resolution.record', 'gates' => ['bidding.postqual.passed', 'award.resolution_recorded', $noProtest], 'assignment_role' => 'hope'],
            ['code' => 'approve_award', 'from' => 'recommended', 'to' => 'hope_approved', 'permission' => 'award.decision.approve', 'gates' => ['award.funding', 'award.conflict_check', 'award.supplier_eligible', $noProtest], 'forbids_same_actor_after' => ['recommend']],
            ['code' => 'decline_award', 'from' => 'recommended', 'to' => 'post_qualifying', 'permission' => 'award.decision.decline', 'reason_required' => true],
            ['code' => 'issue_noa', 'from' => 'hope_approved', 'to' => 'noa_issued', 'permission' => 'award.noa.issue', 'gates' => ['award.epa', $noProtest]],
            ['code' => 'contract_signed', 'from' => 'noa_issued', 'to' => 'contracted', 'permission' => 'contract.sign', 'gates' => ['contract.signed']],
            ['code' => 'issue_ntp', 'from' => 'contracted', 'to' => 'ntp_issued', 'permission' => 'contract.ntp.issue', 'gates' => ['contract.signed', 'contract.performance_security', $noProtest]],
            ['code' => 'close', 'from' => 'ntp_issued', 'to' => 'closed', 'permission' => 'procurement.activity.close'],
        ];

        // A suspended activity cannot move forward; cancel, fail and close stay possible.
        $activity = array_map(static fn (array $t): array => in_array($t['code'], ['close'], true) ? $t : [...$t, 'gates' => [...($t['gates'] ?? []), 'procurement.activity.not_suspended']], $activity);

        foreach (self::CANCELLABLE as $state) {
            $activity[] = ['code' => 'cancel', 'from' => $state, 'to' => 'cancelled', 'permission' => 'procurement.activity.cancel', 'reason_required' => true];
        }

        foreach (self::FAILABLE as $state) {
            $activity[] = ['code' => 'declare_failed', 'from' => $state, 'to' => 'failed', 'permission' => 'bidding.failed.declare', 'reason_required' => true];
        }

        $this->workflow('procurement.activity', 'Procurement Activity', 'procurement', 'caf_issued', $activity);

        $this->workflow('myca.request', 'MYCA Request', 'myca', 'draft', [
            ['code' => 'submit', 'from' => 'draft', 'to' => 'submitted', 'permission' => 'myca.request.create', 'assignment_role' => 'division_head'],
            ['code' => 'submit', 'from' => 'returned', 'to' => 'submitted', 'permission' => 'myca.request.create', 'assignment_role' => 'division_head'],
            ['code' => 'endorse', 'from' => 'submitted', 'to' => 'endorsed', 'permission' => 'myca.request.endorse', 'forbids_same_actor_after' => ['submit'], 'assignment_role' => 'budget_officer'],
            ['code' => 'return', 'from' => 'submitted', 'to' => 'returned', 'permission' => 'myca.request.endorse', 'reason_required' => true],
            ['code' => 'reject', 'from' => 'submitted', 'to' => 'rejected', 'permission' => 'myca.request.endorse', 'reason_required' => true],
            ['code' => 'record_issuance', 'from' => 'endorsed', 'to' => 'issued_recorded', 'permission' => 'myca.record.manage', 'gates' => ['myca.issuance_evidence']],
        ]);

        // Reminder offsets are operational defaults, not legal values; adjust or disable per BRHMC.
        foreach ([
            'calendar_event' => [[3, 1], 'Procurement date in {{offset_days}} day(s): {{title}}'],
            'supplier_document' => [[30, 7], 'Supplier document expiring in {{offset_days}} day(s): {{title}}'],
            'myca_validity' => [[30], 'MYCA validity ends in {{offset_days}} day(s): {{title}}'],
            'contract_milestone' => [[7, 1], 'Contract milestone due in {{offset_days}} day(s): {{title}}'],
        ] as $source => [$offsets, $subject]) {
            $template = NotificationTemplate::query()->updateOrCreate(
                ['code' => 'reminder.'.$source],
                ['name' => $subject, 'subject_template' => $subject, 'body_template' => '{{title}} — due {{due_at}}.', 'status' => 'active'],
            );

            \App\Models\DeadlineReminderRule::query()->updateOrCreate(
                ['entity_type' => $source],
                ['offset_days' => $offsets, 'notification_template_id' => $template->id, 'event_type' => 'reminder.'.$source, 'enabled' => true],
            );
        }

        $this->workflow('bac.resolution', 'BAC Resolution', 'bac', 'draft', [
            ['code' => 'submit', 'from' => 'draft', 'to' => 'for_approval', 'permission' => 'bac.resolution.draft', 'assignment_role' => 'bac_chair'],
            ['code' => 'submit', 'from' => 'returned', 'to' => 'for_approval', 'permission' => 'bac.resolution.draft', 'assignment_role' => 'bac_chair'],
            ['code' => 'approve', 'from' => 'for_approval', 'to' => 'approved', 'permission' => 'bac.resolution.approve', 'forbids_same_actor_after' => ['submit']],
            ['code' => 'return', 'from' => 'for_approval', 'to' => 'returned', 'permission' => 'bac.resolution.approve', 'reason_required' => true],
        ]);

        foreach ([
            ['workflow.bac.resolution.submit', 'BAC resolution awaiting approval', 'role:bac_chair'],
            ['workflow.bac.resolution.approve', 'BAC resolution approved', 'role:bac_secretariat'],
            ['workflow.procurement.pr.submit', 'Purchase Request awaiting endorsement', 'role:division_head'],
            ['workflow.procurement.pr.endorse', 'Purchase Request awaiting approval', 'role:procurement_officer'],
            ['workflow.procurement.pr.return', 'Purchase Request returned for correction', 'role:end_user,role:project_proponent'],
            ['workflow.procurement.pr.approve', 'Purchase Request approved — CAF needed', 'role:budget_officer'],
            ['workflow.procurement.activity.request_mode', 'Procurement mode decision requested', 'role:bac_chair'],
            ['workflow.procurement.activity.approve_mode', 'Procurement mode approved', 'role:bac_secretariat'],
            ['workflow.procurement.activity.open_bids', 'Bids opened — evaluation can start', 'role:twg_evaluator'],
            ['workflow.procurement.activity.recommend', 'Award recommended by the BAC', 'role:hope'],
            ['workflow.procurement.activity.approve_award', 'Award approved — Notice of Award can be issued', 'role:bac_secretariat'],
            ['workflow.procurement.activity.contract_signed', 'Contract signed — Notice to Proceed can be issued', 'role:hope'],
            ['workflow.myca.request.submit', 'MYCA request awaiting endorsement', 'role:division_head'],
            ['workflow.myca.request.endorse', 'MYCA request endorsed — record the issuance when received', 'role:budget_officer'],
        ] as [$event, $subject, $recipients]) {
            $template = NotificationTemplate::query()->updateOrCreate(
                ['code' => $event],
                ['name' => $subject, 'subject_template' => $subject, 'body_template' => '{{actor_name}}: '.$subject.'.', 'status' => 'active'],
            );

            NotificationEventMapping::query()->updateOrCreate(
                ['event_type' => $event],
                ['notification_template_id' => $template->id, 'channels' => ['in_app'], 'recipient_rule' => $recipients, 'enabled' => true],
            );
        }
    }

    /** @param  list<array<string, mixed>>  $transitions */
    private function workflow(string $code, string $name, string $module, string $initial, array $transitions): void
    {
        WorkflowDefinition::query()->updateOrCreate(
            ['code' => $code, 'version' => 1],
            ['name' => $name, 'status' => 'active', 'definition' => ['initial_state' => $initial, 'module_code' => $module, 'transitions' => $transitions]],
        );
    }
}

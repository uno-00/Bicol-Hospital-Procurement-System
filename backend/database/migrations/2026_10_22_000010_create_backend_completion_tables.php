<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Completes the backend:
 * - Phase 3 gaps: BAC meetings, minutes and resolutions, conflict-of-interest
 *   declarations per assignment, activity suspension, supplier account
 *   tokens (email verification and password reset), reminder firings;
 * - Phase 4: supplier participation and supplier notices;
 * - Phase 6: contract milestones, deliveries, inspections, acceptances,
 *   variations and contract versions, payment tracking, close-out, ratings;
 * - Phase 5: report runs.
 *
 * Decisions and evidence are append-only; corrections are new rows.
 */
return new class extends Migration
{
    public function up(): void
    {
        /* --------------------------------------------- BAC meetings */

        Schema::create('bac_meetings', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('business_number', 40)->unique();
            $table->char('bac_committee_id', 26);
            $table->char('procurement_activity_id', 26)->nullable();
            $table->string('meeting_type', 32);
            $table->string('title');
            $table->dateTime('scheduled_at');
            $table->string('venue', 255)->default('');
            $table->string('status', 16)->default('scheduled');
            $table->timestamp('held_at')->nullable();
            $table->string('cancel_reason', 2000)->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
            $table->foreign('bac_committee_id')->references('id')->on('bac_committees');
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
        });

        Schema::create('bac_meeting_attendance', function (Blueprint $table): void {
            $table->id();
            $table->char('bac_meeting_id', 26);
            $table->foreignId('user_id')->nullable()->constrained();
            $table->string('attendee_name');
            $table->string('attendee_kind', 16);
            $table->boolean('present');
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();
            $table->foreign('bac_meeting_id')->references('id')->on('bac_meetings');
        });

        Schema::create('bac_meeting_minutes', function (Blueprint $table): void {
            $table->id();
            $table->char('bac_meeting_id', 26);
            $table->unsignedInteger('version');
            $table->longText('content');
            $table->char('content_hash', 64);
            $table->string('reason', 2000)->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamp('recorded_at');
            $table->foreign('bac_meeting_id')->references('id')->on('bac_meetings');
            $table->unique(['bac_meeting_id', 'version']);
        });

        Schema::create('bac_resolutions', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('business_number', 40)->unique();
            $table->string('resolution_type', 32);
            $table->char('procurement_activity_id', 26)->nullable();
            $table->char('bac_meeting_id', 26)->nullable();
            $table->string('title');
            $table->longText('body');
            $table->char('workflow_instance_id', 26)->unique();
            $table->char('content_hash', 64)->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->foreign('bac_meeting_id')->references('id')->on('bac_meetings');
            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances');
        });

        Schema::table('awards', function (Blueprint $table): void {
            $table->char('bac_resolution_id', 26)->nullable();
        });

        Schema::create('procurement_assignment_declarations', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('procurement_assignment_id');
            $table->foreign('procurement_assignment_id', 'assignment_decl_assignment_fk')->references('id')->on('procurement_assignments');
            $table->string('declaration', 16); // no_conflict | conflict
            $table->string('statement', 2000);
            $table->foreignId('declared_by')->constrained('users');
            $table->timestamp('declared_at');
        });

        Schema::table('procurement_activities', function (Blueprint $table): void {
            $table->timestamp('suspended_at')->nullable();
            $table->foreignId('suspended_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('suspend_reason', 2000)->nullable();
        });

        Schema::create('procurement_suspensions', function (Blueprint $table): void {
            $table->id();
            $table->char('procurement_activity_id', 26);
            $table->string('action', 16); // suspend | resume
            $table->string('reason', 2000);
            $table->foreignId('actor_id')->constrained('users');
            $table->timestamp('occurred_at');
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
        });

        /* ------------------------------------- Supplier account tokens */

        Schema::create('supplier_account_tokens', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('supplier_account_id')->constrained();
            $table->string('purpose', 16); // verify_email | reset_password
            $table->char('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('used_at')->nullable();
            $table->timestamps();
        });

        Schema::create('reminder_firings', function (Blueprint $table): void {
            $table->id();
            $table->string('source', 48);
            $table->string('entity_id', 64);
            $table->string('due_key', 32);
            $table->integer('offset_days');
            $table->string('recipient', 64);
            $table->timestamp('fired_at');
            $table->unique(['source', 'entity_id', 'due_key', 'offset_days', 'recipient'], 'reminder_firing_uniq');
        });

        /* ---------------------------------------------- Phase 4 portal */

        Schema::create('supplier_participations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('supplier_id')->constrained();
            $table->char('procurement_activity_id', 26);
            $table->foreignId('joined_by_account')->constrained('supplier_accounts');
            $table->timestamp('joined_at');
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->unique(['supplier_id', 'procurement_activity_id'], 'participation_uniq');
        });

        Schema::create('supplier_notices', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->foreignId('supplier_id')->constrained();
            $table->string('kind', 32);
            $table->string('title');
            $table->text('body');
            $table->string('entity_type', 48)->nullable();
            $table->string('entity_id', 64)->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->index(['supplier_id', 'read_at']);
        });

        /* ------------------------------------ Phase 6 implementation */

        Schema::table('contracts', function (Blueprint $table): void {
            $table->date('completion_due_on')->nullable();
        });

        Schema::create('contract_versions', function (Blueprint $table): void {
            $table->id();
            $table->char('contract_id', 26);
            $table->unsignedInteger('version');
            $table->decimal('amount', 18, 2);
            $table->date('completion_due_on')->nullable();
            $table->char('contract_variation_id', 26)->nullable();
            $table->string('reason', 2000);
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamp('recorded_at');
            $table->foreign('contract_id')->references('id')->on('contracts');
            $table->unique(['contract_id', 'version']);
        });

        Schema::create('contract_milestones', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('contract_id', 26);
            $table->unsignedInteger('sequence');
            $table->string('title');
            $table->text('deliverable');
            $table->date('due_on');
            $table->string('responsible', 255)->default('');
            $table->string('status', 16)->default('pending');
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();
            $table->foreign('contract_id')->references('id')->on('contracts');
            $table->unique(['contract_id', 'sequence']);
        });

        Schema::create('contract_deliveries', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('contract_id', 26);
            $table->char('contract_milestone_id', 26)->nullable();
            $table->string('reference', 128);
            $table->date('delivered_on');
            $table->text('description');
            $table->string('status', 16)->default('for_inspection');
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();
            $table->foreign('contract_id')->references('id')->on('contracts');
            $table->foreign('contract_milestone_id')->references('id')->on('contract_milestones');
        });

        Schema::create('contract_inspections', function (Blueprint $table): void {
            $table->id();
            $table->char('contract_delivery_id', 26);
            $table->date('inspected_on');
            $table->string('result', 16); // passed | failed | partial
            $table->text('findings');
            $table->foreignId('inspected_by')->constrained('users');
            $table->timestamp('recorded_at');
            $table->foreign('contract_delivery_id')->references('id')->on('contract_deliveries');
        });

        Schema::create('contract_acceptances', function (Blueprint $table): void {
            $table->id();
            $table->char('contract_delivery_id', 26);
            $table->string('decision', 16); // accepted | rejected
            $table->string('reason', 2000)->nullable();
            $table->foreignId('decided_by')->constrained('users');
            $table->timestamp('decided_at');
            $table->foreign('contract_delivery_id')->references('id')->on('contract_deliveries');
        });

        Schema::create('contract_variations', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('contract_id', 26);
            $table->string('variation_type', 32);
            $table->text('description');
            $table->decimal('amount_change', 18, 2)->default(0);
            $table->integer('days_change')->default(0);
            $table->string('authority_reference', 255);
            $table->string('reason', 2000);
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamp('recorded_at');
            $table->foreign('contract_id')->references('id')->on('contracts');
        });

        Schema::create('contract_payments', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('contract_id', 26);
            $table->char('contract_delivery_id', 26)->nullable();
            $table->string('reference', 128);
            $table->decimal('amount', 18, 2);
            $table->string('status', 24)->default('processing');
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();
            $table->foreign('contract_id')->references('id')->on('contracts');
            $table->foreign('contract_delivery_id')->references('id')->on('contract_deliveries');
        });

        Schema::create('contract_payment_events', function (Blueprint $table): void {
            $table->id();
            $table->char('contract_payment_id', 26);
            $table->string('status', 24);
            $table->string('evidence_reference', 255);
            $table->string('note', 2000)->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamp('recorded_at');
            $table->foreign('contract_payment_id')->references('id')->on('contract_payments');
        });

        Schema::create('contract_closeouts', function (Blueprint $table): void {
            $table->id();
            $table->char('contract_id', 26)->unique();
            $table->string('evidence_reference', 255);
            $table->text('remarks');
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamp('recorded_at');
            $table->foreign('contract_id')->references('id')->on('contracts');
        });

        Schema::create('contract_ratings', function (Blueprint $table): void {
            $table->id();
            $table->char('contract_id', 26);
            $table->foreignId('supplier_id')->constrained();
            $table->json('scores');
            $table->decimal('overall', 6, 2);
            $table->text('remarks');
            $table->char('legal_policy_version_id', 26);
            $table->foreignId('rated_by')->constrained('users');
            $table->timestamp('rated_at');
            $table->foreign('contract_id')->references('id')->on('contracts');
        });

        /* ------------------------------------------------- Phase 5 */

        Schema::create('report_runs', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('report_code', 64);
            $table->json('filters');
            $table->string('format', 8);
            $table->unsignedInteger('row_count');
            $table->foreignId('run_by')->constrained('users');
            $table->timestamp('run_at');
            $table->index(['report_code', 'run_at']);
        });

        $this->protect();
    }

    public function down(): void
    {
        foreach (self::RULES as $rule) {
            DB::unprepared('DROP TRIGGER IF EXISTS '.$rule[0]);
        }

        foreach (['report_runs', 'contract_ratings', 'contract_closeouts', 'contract_payment_events', 'contract_payments', 'contract_variations',
            'contract_acceptances', 'contract_inspections', 'contract_deliveries', 'contract_milestones', 'contract_versions',
            'supplier_notices', 'supplier_participations', 'reminder_firings', 'supplier_account_tokens', 'procurement_suspensions',
            'procurement_assignment_declarations', 'bac_resolutions', 'bac_meeting_minutes', 'bac_meeting_attendance', 'bac_meetings'] as $table) {
            if ($table === 'bac_resolutions') {
                Schema::table('awards', fn (Blueprint $t) => $t->dropColumn('bac_resolution_id'));
            }

            Schema::dropIfExists($table);
        }

        Schema::table('contracts', fn (Blueprint $t) => $t->dropColumn('completion_due_on'));
        Schema::table('procurement_activities', function (Blueprint $t): void {
            $t->dropConstrainedForeignId('suspended_by');
            $t->dropColumn(['suspended_at', 'suspend_reason']);
        });
    }

    /** name, table, event, condition, message */
    private const RULES = [
        ['bac_minutes_no_update', 'bac_meeting_minutes', 'UPDATE', null, 'bac_meeting_minutes is append-only'],
        ['bac_minutes_no_delete', 'bac_meeting_minutes', 'DELETE', null, 'bac_meeting_minutes is append-only'],
        ['bac_resolutions_locked', 'bac_resolutions', 'UPDATE', 'OLD.approved_at IS NOT NULL AND (NEW.body <> OLD.body OR NEW.title <> OLD.title OR NEW.business_number <> OLD.business_number)', 'an approved BAC resolution cannot be changed'],
        ['bac_resolutions_no_delete', 'bac_resolutions', 'DELETE', null, 'BAC resolutions cannot be deleted'],
        ['assignment_decl_no_update', 'procurement_assignment_declarations', 'UPDATE', null, 'declarations are append-only'],
        ['assignment_decl_no_delete', 'procurement_assignment_declarations', 'DELETE', null, 'declarations are append-only'],
        ['suspensions_no_update', 'procurement_suspensions', 'UPDATE', null, 'procurement_suspensions is append-only'],
        ['suspensions_no_delete', 'procurement_suspensions', 'DELETE', null, 'procurement_suspensions is append-only'],
        ['contract_versions_no_update', 'contract_versions', 'UPDATE', null, 'contract_versions is append-only'],
        ['contract_versions_no_delete', 'contract_versions', 'DELETE', null, 'contract_versions is append-only'],
        ['contract_inspections_no_update', 'contract_inspections', 'UPDATE', null, 'contract_inspections is append-only'],
        ['contract_inspections_no_delete', 'contract_inspections', 'DELETE', null, 'contract_inspections is append-only'],
        ['contract_accept_no_update', 'contract_acceptances', 'UPDATE', null, 'contract_acceptances is append-only'],
        ['contract_accept_no_delete', 'contract_acceptances', 'DELETE', null, 'contract_acceptances is append-only'],
        ['contract_variations_no_update', 'contract_variations', 'UPDATE', null, 'contract_variations is append-only'],
        ['contract_variations_no_delete', 'contract_variations', 'DELETE', null, 'contract_variations is append-only'],
        ['contract_pay_events_no_update', 'contract_payment_events', 'UPDATE', null, 'contract_payment_events is append-only'],
        ['contract_pay_events_no_delete', 'contract_payment_events', 'DELETE', null, 'contract_payment_events is append-only'],
        ['contract_payments_no_delete', 'contract_payments', 'DELETE', null, 'contract payments cannot be deleted'],
        ['contract_closeouts_no_update', 'contract_closeouts', 'UPDATE', null, 'contract_closeouts is append-only'],
        ['contract_closeouts_no_delete', 'contract_closeouts', 'DELETE', null, 'contract_closeouts is append-only'],
        ['contract_ratings_no_update', 'contract_ratings', 'UPDATE', null, 'contract_ratings is append-only'],
        ['contract_ratings_no_delete', 'contract_ratings', 'DELETE', null, 'contract_ratings is append-only'],
        ['contract_deliveries_no_delete', 'contract_deliveries', 'DELETE', null, 'contract deliveries cannot be deleted'],
        ['contract_milestones_no_delete', 'contract_milestones', 'DELETE', null, 'contract milestones cannot be deleted'],
        ['report_runs_no_update', 'report_runs', 'UPDATE', null, 'report_runs is append-only'],
        ['report_runs_no_delete', 'report_runs', 'DELETE', null, 'report_runs is append-only'],
        ['bac_meetings_no_delete', 'bac_meetings', 'DELETE', null, 'BAC meetings cannot be deleted'],
        // Retained procurement records are never hard-deleted (AGENTS.md rule 4, FR-ACC-017).
        ['purchase_requests_no_delete', 'purchase_requests', 'DELETE', null, 'purchase requests cannot be deleted'],
        ['activities_no_delete', 'procurement_activities', 'DELETE', null, 'procurement activities cannot be deleted'],
        ['suppliers_no_delete', 'suppliers', 'DELETE', null, 'supplier records cannot be deleted'],
        ['supplier_documents_no_delete', 'supplier_documents', 'DELETE', null, 'supplier documents cannot be deleted'],
        ['myca_requests_no_delete', 'myca_requests', 'DELETE', null, 'MYCA records cannot be deleted'],
        ['bid_openings_no_delete', 'bid_openings', 'DELETE', null, 'bid openings cannot be deleted'],
        ['bid_protests_no_delete', 'bid_protests', 'DELETE', null, 'protests cannot be deleted'],
        ['post_quals_no_delete', 'post_qualifications', 'DELETE', null, 'post-qualifications cannot be deleted'],
        ['bac_committees_no_delete', 'bac_committees', 'DELETE', null, 'BAC committees cannot be deleted'],
        ['calendar_events_no_delete', 'procurement_calendar_events', 'DELETE', null, 'calendar events cannot be deleted'],
    ];

    private function protect(): void
    {
        $driver = Schema::getConnection()->getDriverName();

        foreach (self::RULES as [$name, $table, $event, $condition, $message]) {
            if ($driver === 'mysql') {
                $signal = "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '{$message}'";
                $body = $condition === null ? $signal : "BEGIN IF {$condition} THEN {$signal}; END IF; END";
                DB::unprepared("CREATE TRIGGER {$name} BEFORE {$event} ON {$table} FOR EACH ROW {$body}");
            } elseif ($driver === 'sqlite') {
                $when = $condition === null ? '' : " WHEN {$condition}";
                DB::unprepared("CREATE TRIGGER {$name} BEFORE {$event} ON {$table} FOR EACH ROW{$when} BEGIN SELECT RAISE(ABORT, '{$message}'); END");
            }
        }
    }
};

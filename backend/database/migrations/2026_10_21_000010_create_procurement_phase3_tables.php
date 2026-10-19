<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 2.5 (suppliers, BAC committees and TWG assignments, MYCA) and
 * Phase 3 (Purchase Request through Notice to Proceed).
 *
 * Decisions, findings and evidence are append-only; a correction is a new
 * row that supersedes the old one. Sealed bid contents are stored only as
 * ciphertext; the amount column stays NULL until the authorised opening.
 */
return new class extends Migration
{
    public function up(): void
    {
        /* ---------------------------------------------------- Suppliers */

        Schema::table('suppliers', function (Blueprint $table): void {
            $table->string('business_number', 32)->nullable()->unique();
            $table->string('trade_name')->nullable();
            $table->string('tin', 32)->nullable();
            $table->string('organization_type', 64)->nullable();
            $table->string('address', 500)->nullable();
            $table->string('contact_name')->nullable();
            $table->string('contact_email')->nullable();
            $table->string('contact_phone', 64)->nullable();
            $table->string('philgeps_reference', 64)->nullable();
            $table->string('eligibility_status', 16)->default('eligible');
            $table->string('review_note', 2000)->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->unsignedBigInteger('record_version')->default(1);
        });

        Schema::create('supplier_documents', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->foreignId('supplier_id')->constrained();
            $table->string('document_type', 64);
            $table->string('reference_no', 128)->default('');
            $table->date('issued_on')->nullable();
            $table->date('valid_until')->nullable();
            $table->char('supersedes_id', 26)->nullable()->unique();
            $table->string('original_filename');
            $table->string('object_key');
            $table->char('sha256', 64);
            $table->unsignedBigInteger('size_bytes');
            $table->string('scan_result', 16);
            $table->string('validation', 24)->default('pending');
            $table->foreignId('uploaded_by_account')->nullable()->constrained('supplier_accounts')->nullOnDelete();
            $table->timestamps();
            $table->foreign('supersedes_id')->references('id')->on('supplier_documents');
            $table->index(['supplier_id', 'document_type']);
        });

        Schema::create('supplier_document_reviews', function (Blueprint $table): void {
            $table->id();
            $table->char('supplier_document_id', 26);
            $table->string('decision', 24);
            $table->string('reason', 2000)->nullable();
            $table->foreignId('reviewed_by')->constrained('users');
            $table->timestamp('reviewed_at');
            $table->foreign('supplier_document_id')->references('id')->on('supplier_documents');
        });

        Schema::create('supplier_status_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('supplier_id')->constrained();
            $table->string('kind', 16); // registration | eligibility
            $table->string('from_status', 16)->nullable();
            $table->string('to_status', 16);
            $table->string('reason', 2000)->nullable();
            $table->string('reference', 255)->nullable();
            $table->date('effective_until')->nullable();
            $table->string('actor_type', 16);
            $table->unsignedBigInteger('actor_id');
            $table->timestamp('occurred_at');
            $table->index(['supplier_id', 'kind']);
        });

        /* ---------------------------------------------- BAC and the TWG */

        Schema::create('bac_committees', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('kind', 8); // bac | twg
            $table->string('name');
            $table->string('basis', 500)->default('');
            $table->date('effective_from');
            $table->date('effective_to')->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
        });

        Schema::create('bac_committee_members', function (Blueprint $table): void {
            $table->id();
            $table->char('bac_committee_id', 26);
            $table->foreignId('user_id')->constrained();
            $table->string('member_role', 32);
            $table->date('effective_from');
            $table->date('effective_to')->nullable();
            $table->string('end_reason', 2000)->nullable();
            $table->foreignId('added_by')->constrained('users');
            $table->timestamps();
            $table->foreign('bac_committee_id')->references('id')->on('bac_committees');
            $table->index(['bac_committee_id', 'user_id']);
        });

        /* --------------------------------------------------------- MYCA */

        Schema::create('myca_requests', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('business_number', 32)->unique();
            $table->unsignedSmallInteger('fiscal_year');
            $table->foreignId('office_id')->constrained();
            $table->char('project_proposal_id', 26);
            $table->string('title');
            $table->decimal('total_amount', 18, 2);
            $table->json('year_amounts');
            $table->text('justification');
            $table->char('workflow_instance_id', 26)->unique();
            $table->string('issuance_reference', 128)->nullable();
            $table->string('issuing_authority', 255)->nullable();
            $table->date('issued_on')->nullable();
            $table->date('valid_from')->nullable();
            $table->date('valid_to')->nullable();
            $table->char('evidence_artifact_id', 26)->nullable();
            $table->foreignId('issuance_recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('issuance_recorded_at')->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
            $table->foreign('project_proposal_id')->references('id')->on('project_proposals');
            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances');
        });

        /* ------------------------------------------- Purchase Requests */

        Schema::create('purchase_requests', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('business_number', 32)->unique();
            $table->unsignedSmallInteger('fiscal_year');
            $table->foreignId('office_id')->constrained();
            $table->foreignId('division_id')->constrained('offices');
            $table->char('final_ppmp_id', 26);
            $table->char('final_ppmp_item_id', 26);
            $table->char('project_proposal_id', 26)->nullable();
            $table->char('fund_id', 26)->nullable();
            $table->string('title');
            $table->text('purpose');
            $table->string('category', 128)->default('');
            $table->decimal('total', 18, 2)->default(0);
            $table->json('market_study')->nullable();
            $table->json('tor')->nullable();
            $table->char('myca_request_id', 26)->nullable();
            $table->char('workflow_instance_id', 26)->unique();
            $table->foreignId('created_by')->constrained('users');
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
            $table->foreign('final_ppmp_id')->references('id')->on('final_ppmps');
            $table->foreign('final_ppmp_item_id')->references('id')->on('final_ppmp_items');
            $table->foreign('fund_id')->references('id')->on('funds');
            $table->foreign('myca_request_id')->references('id')->on('myca_requests');
            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances');
            $table->index(['final_ppmp_item_id']);
        });

        Schema::create('purchase_request_lines', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('purchase_request_id', 26);
            $table->unsignedInteger('line_number');
            $table->string('description');
            $table->text('specification');
            $table->string('unit', 32);
            $table->decimal('quantity', 14, 2);
            $table->decimal('unit_cost', 18, 4);
            $table->decimal('amount', 18, 2);
            $table->timestamps();
            $table->foreign('purchase_request_id')->references('id')->on('purchase_requests')->cascadeOnDelete();
        });

        /* ------------------------------------------------------- CAF */

        Schema::create('cafs', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('business_number', 32)->nullable()->unique();
            $table->unsignedSmallInteger('fiscal_year');
            $table->char('purchase_request_id', 26);
            $table->foreignId('office_id')->constrained();
            $table->foreignId('division_id')->constrained('offices');
            $table->char('fund_id', 26);
            $table->string('object_of_expenditure');
            $table->decimal('amount', 18, 2);
            $table->text('purpose');
            $table->string('status', 16)->default('prepared');
            $table->foreignId('prepared_by')->constrained('users');
            $table->timestamp('prepared_at');
            $table->foreignId('issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('issued_at')->nullable();
            $table->char('content_hash', 64)->nullable();
            $table->char('supersedes_id', 26)->nullable()->unique();
            $table->string('supersession_reason', 2000)->nullable();
            $table->timestamp('superseded_at')->nullable();
            $table->timestamp('released_at')->nullable();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
            $table->foreign('purchase_request_id')->references('id')->on('purchase_requests');
            $table->foreign('fund_id')->references('id')->on('funds');
            $table->foreign('supersedes_id')->references('id')->on('cafs');
        });

        Schema::table('fund_ledger_entries', function (Blueprint $table): void {
            $table->char('purchase_request_id', 26)->nullable();
            $table->char('caf_id', 26)->nullable();
            $table->index(['purchase_request_id']);
            $table->index(['caf_id']);
        });

        /* ---------------------------------------- Procurement activity */

        Schema::create('procurement_activities', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('business_number', 32)->unique();
            $table->unsignedSmallInteger('fiscal_year');
            $table->foreignId('office_id')->constrained();
            $table->char('purchase_request_id', 26)->unique();
            $table->char('caf_id', 26);
            $table->string('title');
            $table->decimal('abc', 18, 2);
            $table->string('category', 128)->default('');
            $table->text('description')->nullable();
            $table->string('delivery_period', 255)->default('');
            $table->json('mode_recommendation')->nullable();
            $table->foreignId('mode_requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('mode_requested_at')->nullable();
            $table->string('mode_code', 64)->nullable();
            $table->string('mode_label')->nullable();
            $table->text('mode_justification')->nullable();
            $table->foreignId('mode_decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('mode_decided_at')->nullable();
            $table->char('workflow_instance_id', 26)->unique();
            $table->foreignId('created_by')->constrained('users');
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
            $table->foreign('purchase_request_id')->references('id')->on('purchase_requests');
            $table->foreign('caf_id')->references('id')->on('cafs');
            $table->foreign('workflow_instance_id')->references('id')->on('workflow_instances');
        });

        Schema::create('procurement_assignments', function (Blueprint $table): void {
            $table->id();
            $table->char('procurement_activity_id', 26);
            $table->foreignId('user_id')->constrained();
            $table->string('role', 32); // twg_lead | twg_member | observer
            $table->foreignId('assigned_by')->constrained('users');
            $table->timestamp('assigned_at');
            $table->timestamp('released_at')->nullable();
            $table->string('release_reason', 2000)->nullable();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->index(['procurement_activity_id', 'user_id']);
        });

        Schema::create('procurement_calendar_events', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('procurement_activity_id', 26);
            $table->string('type', 32);
            $table->string('label');
            $table->dateTime('planned_at');
            $table->dateTime('actual_at')->nullable();
            $table->string('venue', 255)->default('');
            $table->string('responsible', 255)->default('');
            $table->string('status', 16)->default('scheduled');
            $table->string('note', 2000)->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
        });

        Schema::create('procurement_calendar_changes', function (Blueprint $table): void {
            $table->id();
            $table->char('procurement_calendar_event_id', 26);
            $table->dateTime('from_at');
            $table->dateTime('to_at');
            $table->string('reason', 2000);
            $table->char('bid_bulletin_id', 26)->nullable();
            $table->foreignId('changed_by')->constrained('users');
            $table->timestamp('changed_at');
            $table->foreign('procurement_calendar_event_id', 'calendar_change_event_fk')->references('id')->on('procurement_calendar_events');
        });

        Schema::create('procurement_postings', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('procurement_activity_id', 26);
            $table->string('channel', 32);
            $table->string('reference', 255)->nullable();
            $table->date('posted_on');
            $table->string('note', 2000)->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamp('recorded_at');
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
        });

        Schema::create('bid_bulletins', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('procurement_activity_id', 26);
            $table->unsignedInteger('sequence');
            $table->string('business_number', 40);
            $table->string('subject');
            $table->text('content');
            $table->boolean('material');
            $table->dateTime('previous_deadline')->nullable();
            $table->dateTime('new_deadline')->nullable();
            $table->string('deadline_reason', 2000)->nullable();
            $table->foreignId('issued_by')->constrained('users');
            $table->timestamp('issued_at');
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->unique(['procurement_activity_id', 'sequence']);
        });

        Schema::create('procurement_clarifications', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('procurement_activity_id', 26);
            $table->text('question');
            $table->string('asked_by_name');
            $table->foreignId('supplier_id')->nullable()->constrained();
            $table->string('channel', 64);
            $table->timestamp('asked_at');
            $table->text('answer')->nullable();
            $table->foreignId('answered_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('answered_at')->nullable();
            $table->char('bid_bulletin_id', 26)->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
        });

        /* ------------------------------------------------------ Bidding */

        Schema::create('bid_submissions', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('procurement_activity_id', 26);
            $table->foreignId('supplier_id')->constrained();
            $table->foreignId('supplier_account_id')->constrained();
            $table->string('receipt_number', 40)->unique();
            $table->timestamp('submitted_at');
            $table->string('custody_driver', 32);
            $table->string('key_reference', 128);
            $table->longText('sealed_payload');
            $table->char('package_hash', 64);
            $table->unsignedInteger('documents_count')->default(0);
            $table->string('status', 16)->default('submitted');
            $table->timestamp('withdrawn_at')->nullable();
            $table->decimal('amount_as_read', 18, 2)->nullable();
            $table->string('bid_security_form', 64)->nullable();
            $table->decimal('bid_security_amount', 18, 2)->nullable();
            $table->timestamp('opened_at')->nullable();
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->index(['procurement_activity_id', 'supplier_id']);
        });

        Schema::create('bid_submission_files', function (Blueprint $table): void {
            $table->id();
            $table->char('bid_submission_id', 26);
            $table->string('original_filename');
            $table->string('object_key');
            $table->char('ciphertext_sha256', 64);
            $table->unsignedBigInteger('size_bytes');
            $table->timestamps();
            $table->foreign('bid_submission_id')->references('id')->on('bid_submissions');
        });

        Schema::create('bid_submission_rejections', function (Blueprint $table): void {
            $table->id();
            $table->char('procurement_activity_id', 26);
            $table->foreignId('supplier_id')->constrained();
            $table->timestamp('attempted_at');
            $table->string('reason', 255);
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
        });

        Schema::create('bid_openings', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('procurement_activity_id', 26)->unique();
            $table->dateTime('scheduled_at')->nullable();
            $table->string('venue', 255)->default('');
            $table->timestamp('intake_closed_at')->nullable();
            $table->foreignId('intake_closed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('received_count')->nullable();
            $table->string('video_reference', 500)->nullable();
            $table->timestamp('opened_at')->nullable();
            $table->foreignId('opened_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
        });

        Schema::create('bid_opening_attendance', function (Blueprint $table): void {
            $table->id();
            $table->char('bid_opening_id', 26);
            $table->foreignId('user_id')->constrained();
            $table->boolean('present');
            $table->string('note', 500)->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();
            $table->foreign('bid_opening_id')->references('id')->on('bid_openings');
            $table->unique(['bid_opening_id', 'user_id']);
        });

        Schema::create('bid_opening_observers', function (Blueprint $table): void {
            $table->id();
            $table->char('bid_opening_id', 26);
            $table->string('name');
            $table->string('organization');
            $table->string('kind', 32);
            $table->timestamp('signed_in_at');
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();
            $table->foreign('bid_opening_id')->references('id')->on('bid_openings');
        });

        Schema::create('bid_opening_records', function (Blueprint $table): void {
            $table->id();
            $table->char('bid_opening_id', 26);
            $table->unsignedInteger('version');
            $table->json('readings');
            $table->char('content_hash', 64);
            $table->string('reason', 2000)->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamp('recorded_at');
            $table->foreign('bid_opening_id')->references('id')->on('bid_openings');
            $table->unique(['bid_opening_id', 'version']);
        });

        Schema::create('bid_evaluation_entries', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('procurement_activity_id', 26);
            $table->char('bid_submission_id', 26);
            $table->string('kind', 16); // completeness | eligibility | technical | financial
            $table->string('result', 24);
            $table->json('data')->nullable();
            $table->unsignedInteger('version');
            $table->char('supersedes_id', 26)->nullable()->unique();
            $table->string('reason', 2000)->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamp('recorded_at');
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->foreign('bid_submission_id')->references('id')->on('bid_submissions');
            $table->foreign('supersedes_id')->references('id')->on('bid_evaluation_entries');
            $table->unique(['bid_submission_id', 'kind', 'version'], 'bid_eval_version_uniq');
        });

        Schema::create('bid_abstracts', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('procurement_activity_id', 26);
            $table->string('business_number', 40)->unique();
            $table->json('content');
            $table->char('content_hash', 64);
            $table->foreignId('generated_by')->constrained('users');
            $table->timestamp('generated_at');
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
        });

        Schema::create('bid_rankings', function (Blueprint $table): void {
            $table->id();
            $table->char('procurement_activity_id', 26);
            $table->unsignedInteger('version');
            $table->json('entries');
            $table->char('legal_policy_version_id', 26)->nullable();
            $table->string('reason', 2000)->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamp('recorded_at');
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->unique(['procurement_activity_id', 'version']);
        });

        Schema::create('post_qualifications', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('procurement_activity_id', 26);
            $table->char('bid_submission_id', 26)->unique();
            $table->unsignedInteger('rank');
            $table->decimal('calculated_amount', 18, 2);
            $table->string('status', 16)->default('in_progress');
            $table->json('findings')->nullable();
            $table->foreignId('findings_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('findings_at')->nullable();
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->string('decision_reason', 2000)->nullable();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->foreign('bid_submission_id')->references('id')->on('bid_submissions');
        });

        Schema::create('bid_protests', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('business_number', 40)->unique();
            $table->char('procurement_activity_id', 26);
            $table->foreignId('supplier_id')->nullable()->constrained();
            $table->string('kind', 32);
            $table->string('contested_decision', 500);
            $table->text('grounds');
            $table->timestamp('filed_at');
            $table->foreignId('received_by')->constrained('users');
            $table->string('status', 16)->default('filed');
            $table->string('decision', 16)->nullable();
            $table->string('decision_reason', 2000)->nullable();
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
        });

        /* -------------------------------------------------------- Award */

        Schema::create('awards', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->char('procurement_activity_id', 26);
            $table->char('bid_submission_id', 26);
            $table->foreignId('supplier_id')->constrained();
            $table->decimal('amount', 18, 2);
            $table->string('resolution_number', 64);
            $table->date('resolution_date');
            $table->text('resolution_summary');
            $table->foreignId('recorded_by')->constrained('users');
            $table->json('conflict_check')->nullable();
            $table->foreignId('conflict_checked_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('conflict_checked_at')->nullable();
            $table->string('status', 16)->default('recommended');
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->string('decline_reason', 2000)->nullable();
            $table->string('noa_number', 40)->nullable()->unique();
            $table->foreignId('noa_issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('noa_issued_at')->nullable();
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->foreign('bid_submission_id')->references('id')->on('bid_submissions');
        });

        /* ----------------------------------------------------- Contract */

        Schema::create('contracts', function (Blueprint $table): void {
            $table->char('id', 26)->primary();
            $table->string('business_number', 40)->unique();
            $table->char('procurement_activity_id', 26)->unique();
            $table->char('award_id', 26)->unique();
            $table->foreignId('supplier_id')->constrained();
            $table->string('title');
            $table->decimal('amount', 18, 2);
            $table->text('terms')->nullable();
            $table->string('delivery_period', 255)->default('');
            $table->string('status', 16)->default('draft');
            $table->json('signature_ladder')->nullable();
            $table->char('legal_policy_version_id', 26)->nullable();
            $table->string('legal_review_remarks', 2000)->nullable();
            $table->foreignId('legal_reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('legal_reviewed_at')->nullable();
            $table->string('security_form', 64)->nullable();
            $table->decimal('security_amount', 18, 2)->nullable();
            $table->string('security_reference', 128)->nullable();
            $table->timestamp('security_received_at')->nullable();
            $table->foreignId('security_validated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('security_validated_at')->nullable();
            $table->char('content_hash', 64)->nullable();
            $table->string('ntp_number', 40)->nullable()->unique();
            $table->foreignId('ntp_issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('ntp_issued_at')->nullable();
            $table->date('ntp_effective_on')->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->unsignedBigInteger('record_version')->default(1);
            $table->timestamps();
            $table->foreign('procurement_activity_id')->references('id')->on('procurement_activities');
            $table->foreign('award_id')->references('id')->on('awards');
        });

        Schema::create('contract_signatures', function (Blueprint $table): void {
            $table->id();
            $table->char('contract_id', 26);
            $table->unsignedInteger('step');
            $table->string('signatory_role', 64);
            $table->string('signatory_name');
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamp('signed_at');
            $table->string('evidence_reference', 500)->default('');
            $table->foreign('contract_id')->references('id')->on('contracts');
            $table->unique(['contract_id', 'step']);
        });

        $this->protect();
    }

    public function down(): void
    {
        foreach (self::RULES as $rule) {
            DB::unprepared('DROP TRIGGER IF EXISTS '.$rule[0]);
        }

        foreach ([
            'contract_signatures', 'contracts', 'awards', 'bid_protests', 'post_qualifications', 'bid_rankings',
            'bid_abstracts', 'bid_evaluation_entries', 'bid_opening_records', 'bid_opening_observers',
            'bid_opening_attendance', 'bid_openings', 'bid_submission_rejections', 'bid_submission_files',
            'bid_submissions', 'procurement_clarifications', 'bid_bulletins', 'procurement_postings',
            'procurement_calendar_changes', 'procurement_calendar_events', 'procurement_assignments',
            'procurement_activities',
        ] as $table) {
            Schema::dropIfExists($table);
        }

        Schema::table('fund_ledger_entries', function (Blueprint $table): void {
            $table->dropIndex(['purchase_request_id']);
            $table->dropIndex(['caf_id']);
            $table->dropColumn(['purchase_request_id', 'caf_id']);
        });

        foreach (['cafs', 'purchase_request_lines', 'purchase_requests', 'myca_requests', 'bac_committee_members', 'bac_committees', 'supplier_status_events', 'supplier_document_reviews', 'supplier_documents'] as $table) {
            Schema::dropIfExists($table);
        }

        Schema::table('suppliers', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('reviewed_by');
            $table->dropUnique(['business_number']);
            $table->dropColumn(['business_number', 'trade_name', 'tin', 'organization_type', 'address', 'contact_name', 'contact_email', 'contact_phone', 'philgeps_reference', 'eligibility_status', 'review_note', 'reviewed_at', 'submitted_at', 'record_version']);
        });
    }

    /** name, table, event, condition, message */
    private const RULES = [
        // Append-only evidence.
        ['supplier_doc_reviews_no_update', 'supplier_document_reviews', 'UPDATE', null, 'supplier_document_reviews is append-only'],
        ['supplier_doc_reviews_no_delete', 'supplier_document_reviews', 'DELETE', null, 'supplier_document_reviews is append-only'],
        ['supplier_status_events_no_update', 'supplier_status_events', 'UPDATE', null, 'supplier_status_events is append-only'],
        ['supplier_status_events_no_delete', 'supplier_status_events', 'DELETE', null, 'supplier_status_events is append-only'],
        ['calendar_changes_no_update', 'procurement_calendar_changes', 'UPDATE', null, 'procurement_calendar_changes is append-only'],
        ['calendar_changes_no_delete', 'procurement_calendar_changes', 'DELETE', null, 'procurement_calendar_changes is append-only'],
        ['postings_no_update', 'procurement_postings', 'UPDATE', null, 'procurement_postings is append-only'],
        ['postings_no_delete', 'procurement_postings', 'DELETE', null, 'procurement_postings is append-only'],
        ['bulletins_no_update', 'bid_bulletins', 'UPDATE', null, 'bid_bulletins is append-only'],
        ['bulletins_no_delete', 'bid_bulletins', 'DELETE', null, 'bid_bulletins is append-only'],
        ['opening_records_no_update', 'bid_opening_records', 'UPDATE', null, 'bid_opening_records is append-only'],
        ['opening_records_no_delete', 'bid_opening_records', 'DELETE', null, 'bid_opening_records is append-only'],
        ['bid_eval_no_update', 'bid_evaluation_entries', 'UPDATE', null, 'bid_evaluation_entries is append-only'],
        ['bid_eval_no_delete', 'bid_evaluation_entries', 'DELETE', null, 'bid_evaluation_entries is append-only'],
        ['bid_abstracts_no_update', 'bid_abstracts', 'UPDATE', null, 'bid_abstracts is append-only'],
        ['bid_abstracts_no_delete', 'bid_abstracts', 'DELETE', null, 'bid_abstracts is append-only'],
        ['bid_rankings_no_update', 'bid_rankings', 'UPDATE', null, 'bid_rankings is append-only'],
        ['bid_rankings_no_delete', 'bid_rankings', 'DELETE', null, 'bid_rankings is append-only'],
        ['contract_signatures_no_update', 'contract_signatures', 'UPDATE', null, 'contract_signatures is append-only'],
        ['contract_signatures_no_delete', 'contract_signatures', 'DELETE', null, 'contract_signatures is append-only'],
        ['bid_rejections_no_update', 'bid_submission_rejections', 'UPDATE', null, 'bid_submission_rejections is append-only'],
        ['bid_rejections_no_delete', 'bid_submission_rejections', 'DELETE', null, 'bid_submission_rejections is append-only'],
        // Sealed bids: the package never changes; the amount appears only with the opening.
        ['bid_submissions_sealed', 'bid_submissions', 'UPDATE', 'NEW.sealed_payload <> OLD.sealed_payload OR NEW.package_hash <> OLD.package_hash OR NEW.submitted_at <> OLD.submitted_at', 'a sealed bid package cannot be changed'],
        ['bid_submissions_amount', 'bid_submissions', 'UPDATE', 'NEW.amount_as_read IS NOT NULL AND NEW.opened_at IS NULL', 'a bid amount can only be read at the authorised opening'],
        ['bid_submissions_no_delete', 'bid_submissions', 'DELETE', null, 'bid submissions cannot be deleted'],
        // An issued CAF keeps its number and amount.
        ['cafs_issued_locked', 'cafs', 'UPDATE', 'OLD.issued_at IS NOT NULL AND (NEW.amount <> OLD.amount OR NEW.business_number <> OLD.business_number OR NEW.fund_id <> OLD.fund_id)', 'an issued CAF amount is locked'],
        ['cafs_no_delete', 'cafs', 'DELETE', null, 'CAF records cannot be deleted'],
        ['awards_no_delete', 'awards', 'DELETE', null, 'award records cannot be deleted'],
        ['contracts_no_delete', 'contracts', 'DELETE', null, 'contract records cannot be deleted'],
        ['contracts_signed_locked', 'contracts', 'UPDATE', "OLD.content_hash IS NOT NULL AND (NEW.amount <> OLD.amount OR NEW.terms <> OLD.terms OR NEW.supplier_id <> OLD.supplier_id)", 'a signed contract cannot be changed'],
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

<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Audit\AuditEventController;
use App\Http\Controllers\Api\V1\Budget\BudgetController;
use App\Http\Controllers\Api\V1\CommandProbeController;
use App\Http\Controllers\Api\V1\Identity\AuthorizationProbeController;
use App\Http\Controllers\Api\V1\Identity\InternalAuthController;
use App\Http\Controllers\Api\V1\Identity\ModuleController;
use App\Http\Controllers\Api\V1\Identity\SupplierAuthController;
use App\Http\Controllers\Api\V1\PlatformController;
use App\Http\Controllers\Api\V1\UserController;
use App\Http\Controllers\Api\V1\Notification\NotificationController;
use App\Http\Controllers\Api\V1\Notification\NotificationDeliveryController;
use App\Http\Controllers\Api\V1\Notification\PlatformDeadlineProbeController;
use App\Http\Controllers\Api\V1\Document\PlatformDocumentProbeController;
use App\Http\Controllers\Api\V1\Planning\BudgetCallController;
use App\Http\Controllers\Api\V1\Planning\Bp202WfpController;
use App\Http\Controllers\Api\V1\Planning\DbmPackageController;
use App\Http\Controllers\Api\V1\Planning\HopeSelectionController;
use App\Http\Controllers\Api\V1\Planning\IndicativeAppController;
use App\Http\Controllers\Api\V1\Planning\IndicativePpmpController;
use App\Http\Controllers\Api\V1\Planning\ProjectRankingController;
use App\Http\Controllers\Api\V1\Planning\PlanningAttachmentController;
use App\Http\Controllers\Api\V1\Planning\PlanningWorkspaceController;
use App\Http\Controllers\Api\V1\Planning\PlanningSectionController;
use App\Http\Controllers\Api\V1\Planning\ProjectProposalController;
use App\Http\Controllers\Api\V1\Policy\CalendarController;
use App\Http\Controllers\Api\V1\Policy\LegalPolicyController;
use App\Http\Controllers\Api\V1\Policy\NumberingController;
use App\Http\Controllers\Api\V1\Policy\ReferenceListController;
use App\Http\Controllers\Api\V1\Workflow\PlatformProbeController;
use App\Http\Middleware\AssignRequestId;
use App\Http\Middleware\RequireIdempotencyKey;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')
    ->middleware([AssignRequestId::class, 'throttle:api'])
    ->group(function (): void {
        Route::get('/platform/meta', [PlatformController::class, 'meta']);

        Route::prefix('auth')->group(function (): void {
            Route::post('/login', [InternalAuthController::class, 'login'])
                ->middleware('throttle:auth');
            Route::post('/logout', [InternalAuthController::class, 'logout'])->middleware('auth:internal');
            Route::get('/me', [InternalAuthController::class, 'me'])->middleware(['auth:internal', 'guard.internal']);
            Route::post('/step-up', [InternalAuthController::class, 'stepUp'])->middleware(['auth:internal', 'guard.internal', 'throttle:auth']);
        });

        Route::prefix('supplier/auth')->group(function (): void {
            Route::post('/login', [SupplierAuthController::class, 'login'])
                ->middleware('throttle:auth');
            Route::post('/logout', [SupplierAuthController::class, 'logout'])->middleware('auth:supplier');
            Route::get('/me', [SupplierAuthController::class, 'me'])->middleware(['auth:supplier', 'guard.supplier']);
        });

        Route::middleware(['auth:internal', 'guard.internal'])->group(function (): void {
            Route::get('/admin/modules', [ModuleController::class, 'index'])
                ->middleware('authorize:admin.module.view,admin');

            Route::get('/users', [UserController::class, 'index'])
                ->middleware(['authorize:identity.user.view,identity', 'module.enabled:identity']);

            Route::patch('/users/{user}', [UserController::class, 'update'])
                ->middleware(['authorize:identity.user.update,identity', 'module.enabled:identity']);

            Route::get('/platform/identity/scope-probe', [AuthorizationProbeController::class, 'scope'])
                ->middleware(['authorize:identity.user.view,identity', 'module.enabled:identity']);

            Route::post('/platform/identity/step-up-probe', [AuthorizationProbeController::class, 'stepUp'])
                ->middleware([
                    'throttle:sensitive',
                    'authorize:identity.role.assign,identity',
                    'stepup:identity.role.assign',
                    'module.enabled:identity',
                ]);

            Route::get('/audit/events', [AuditEventController::class, 'index'])
                ->middleware(['authorize:audit.trail.view,audit', 'module.enabled:audit']);

            Route::post('/audit/export', [AuditEventController::class, 'export'])
                ->middleware([
                    'throttle:sensitive',
                    'authorize:audit.trail.export,audit',
                    'stepup:audit.trail.export',
                    'module.enabled:audit',
                ]);

            Route::post('/platform/workflow/probes', [PlatformProbeController::class, 'store'])
                ->middleware(['authorize:workflow.probe.create,workflow', 'module.enabled:workflow']);

            Route::get('/platform/workflow/probes/{probe}', [PlatformProbeController::class, 'show'])
                ->middleware(['authorize:workflow.probe.view,workflow', 'module.enabled:workflow']);

            Route::post('/platform/workflow/probes/{probe}/transitions/{transition}', [PlatformProbeController::class, 'transition'])
                ->middleware(['module.enabled:workflow']);

            Route::get('/policies', [LegalPolicyController::class, 'index'])
                ->middleware(['authorize:policy.policy.view,policy', 'module.enabled:policy']);

            Route::get('/policies/{code}', [LegalPolicyController::class, 'show'])
                ->middleware(['authorize:policy.policy.view,policy', 'module.enabled:policy']);

            Route::post('/policies/{code}/versions', [LegalPolicyController::class, 'storeVersion'])
                ->middleware(['authorize:policy.policy.manage,policy', 'module.enabled:policy']);

            Route::put('/policies/{code}/versions/{version}/rules', [LegalPolicyController::class, 'upsertRule'])
                ->middleware(['authorize:policy.rule.manage,policy', 'module.enabled:policy']);

            Route::post('/policies/{code}/versions/{version}/activate', [LegalPolicyController::class, 'activate'])
                ->middleware([
                    'authorize:policy.version.activate,policy',
                    'stepup:policy.version.activate',
                    'module.enabled:policy',
                ]);

            Route::get('/numbering/schemes', [NumberingController::class, 'index'])
                ->middleware(['authorize:policy.numbering.manage,policy', 'module.enabled:policy']);

            Route::post('/numbering/schemes', [NumberingController::class, 'store'])
                ->middleware(['authorize:policy.numbering.manage,policy', 'module.enabled:policy']);

            Route::post('/platform/numbering/probes', [NumberingController::class, 'allocateProbe'])
                ->middleware(['authorize:policy.numbering.manage,policy', 'module.enabled:policy']);

            Route::get('/calendars/{code}', [CalendarController::class, 'show'])
                ->middleware(['authorize:policy.calendar.manage,policy', 'module.enabled:policy']);

            Route::post('/calendars/{code}/entries', [CalendarController::class, 'storeEntry'])
                ->middleware(['authorize:policy.calendar.manage,policy', 'module.enabled:policy']);

            Route::get('/calendars/{code}/working-days/add', [CalendarController::class, 'addWorkingDays'])
                ->middleware(['authorize:policy.calendar.manage,policy', 'module.enabled:policy']);

            Route::get('/reference-lists', [ReferenceListController::class, 'index'])
                ->middleware(['authorize:policy.reference.manage,policy', 'module.enabled:policy']);

            Route::post('/reference-lists', [ReferenceListController::class, 'store'])
                ->middleware(['authorize:policy.reference.manage,policy', 'module.enabled:policy']);

            Route::get('/reference-lists/{code}/items', [ReferenceListController::class, 'effectiveItems'])
                ->middleware(['authorize:policy.reference.manage,policy', 'module.enabled:policy']);

            Route::post('/reference-lists/{code}/items', [ReferenceListController::class, 'storeItem'])
                ->middleware(['authorize:policy.reference.manage,policy', 'module.enabled:policy']);

            Route::post('/platform/documents/probes', [PlatformDocumentProbeController::class, 'store'])
                ->middleware(['authorize:document.probe.create,document', 'module.enabled:document']);

            Route::get('/platform/documents/probes/{probe}', [PlatformDocumentProbeController::class, 'show'])
                ->middleware(['authorize:document.probe.view,document', 'module.enabled:document']);

            Route::post('/platform/documents/probes/{probe}/versions', [PlatformDocumentProbeController::class, 'uploadVersion'])
                ->middleware(['authorize:document.version.upload,document', 'module.enabled:document']);

            Route::post('/platform/documents/probes/{probe}/submit', [PlatformDocumentProbeController::class, 'submit'])
                ->middleware(['authorize:document.version.upload,document', 'module.enabled:document']);

            Route::post('/platform/documents/probes/{probe}/approve', [PlatformDocumentProbeController::class, 'approve'])
                ->middleware(['authorize:document.version.approve,document', 'module.enabled:document']);

            Route::get('/platform/documents/probes/{probe}/versions/{version}/download', [PlatformDocumentProbeController::class, 'download'])
                ->middleware(['authorize:document.version.download,document', 'module.enabled:document']);

            Route::get('/platform/documents/probes/{probe}/versions/{version}/access-events', [PlatformDocumentProbeController::class, 'accessEvents'])
                ->middleware(['authorize:document.access_log.view,document', 'module.enabled:document']);

            Route::get('/notifications', [NotificationController::class, 'index'])
                ->middleware(['authorize:notification.own.view,notification', 'module.enabled:notification']);

            Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markRead'])
                ->middleware(['authorize:notification.own.view,notification', 'module.enabled:notification']);

            Route::get('/notifications/deliveries', [NotificationDeliveryController::class, 'index'])
                ->middleware(['authorize:notification.delivery.view,notification', 'module.enabled:notification']);

            Route::post('/platform/notifications/deadline-probes', [PlatformDeadlineProbeController::class, 'store'])
                ->middleware(['authorize:notification.probe.create,notification', 'module.enabled:notification']);

            Route::get('/platform/notifications/deadline-probes/{probe}', [PlatformDeadlineProbeController::class, 'show'])
                ->middleware(['authorize:notification.probe.view,notification', 'module.enabled:notification']);

            Route::get('/planning/workspace', [PlanningWorkspaceController::class, 'show'])
                ->middleware(['module.enabled:planning']);

            Route::get('/planning/budget-calls', [BudgetCallController::class, 'index'])
                ->middleware(['authorize:planning.budget_call.view,planning', 'module.enabled:planning']);

            Route::post('/planning/budget-calls', [BudgetCallController::class, 'store'])
                ->middleware(['authorize:planning.budget_call.create,planning', 'module.enabled:planning']);

            Route::get('/planning/budget-calls/{budgetCall}', [BudgetCallController::class, 'show'])
                ->middleware(['authorize:planning.budget_call.view,planning', 'module.enabled:planning']);

            Route::patch('/planning/budget-calls/{budgetCall}', [BudgetCallController::class, 'update'])
                ->middleware(['authorize:planning.budget_call.create,planning', 'module.enabled:planning']);

            Route::post('/planning/budget-calls/{budgetCall}/documents', [BudgetCallController::class, 'attachDocument'])
                ->middleware(['authorize:document.version.upload,document', 'module.enabled:planning']);

            Route::post('/planning/attachments/{attachment}/approve', [PlanningAttachmentController::class, 'approve'])
                ->middleware(['authorize:document.version.approve,document', 'module.enabled:planning']);

            Route::post('/planning/budget-calls/{budgetCall}/memorandum', [BudgetCallController::class, 'attachMemorandum'])
                ->middleware(['authorize:planning.budget_call.create,planning', 'module.enabled:planning']);

            Route::post('/planning/budget-calls/{budgetCall}/open', [BudgetCallController::class, 'open'])
                ->middleware(['authorize:planning.budget_call.open,planning', 'module.enabled:planning']);

            Route::post('/planning/budget-calls/{budgetCall}/close', [BudgetCallController::class, 'close'])
                ->middleware(['authorize:planning.budget_call.close,planning', 'module.enabled:planning']);

            Route::post('/planning/proposals', [ProjectProposalController::class, 'store'])
                ->middleware(['authorize:planning.proposal.create,planning', 'module.enabled:planning']);

            Route::get('/planning/proposals/{proposal}', [ProjectProposalController::class, 'show'])
                ->middleware(['authorize:planning.proposal.view,planning', 'module.enabled:planning']);

            Route::patch('/planning/proposals/{proposal}', [ProjectProposalController::class, 'update'])
                ->middleware(['authorize:planning.proposal.update,planning', 'module.enabled:planning']);

            Route::post('/planning/proposals/{proposal}/transitions/{transition}', [ProjectProposalController::class, 'transition'])
                ->middleware(['module.enabled:planning']);

            Route::post('/planning/proposals/{proposal}/discussion', [ProjectProposalController::class, 'discuss'])
                ->middleware(['authorize:planning.proposal.discuss,planning', 'module.enabled:planning']);

            Route::post('/planning/proposals/{proposal}/documents', [ProjectProposalController::class, 'attachDocument'])
                ->middleware(['authorize:document.version.upload,document', 'module.enabled:planning']);

            Route::get('/planning/proposals/{proposal}/snapshots', [ProjectProposalController::class, 'snapshots'])
                ->middleware(['authorize:planning.proposal.view,planning', 'module.enabled:planning']);

            Route::get('/planning/proposals/{proposal}/completeness', [PlanningSectionController::class, 'completeness'])
                ->middleware(['authorize:planning.proposal.view,planning', 'module.enabled:planning']);

            Route::patch('/planning/proposals/{proposal}/sections/{sectionType}', [PlanningSectionController::class, 'update'])
                ->middleware(['module.enabled:planning']);

            Route::post('/planning/proposals/{proposal}/sections/{sectionType}/documents', [PlanningSectionController::class, 'uploadDocument'])
                ->middleware(['module.enabled:planning']);

            Route::get('/planning/budget-calls/{budgetCall}/indicative-ppmp', [IndicativePpmpController::class, 'index'])
                ->middleware(['authorize:planning.ppmp.view,planning', 'module.enabled:planning']);

            // Create and consolidate authorize in the service: agency PPMPs need
            // planning.ppmp.consolidate, division PPMPs accept planning.ppmp.prepare_own.
            Route::post('/planning/indicative-ppmp', [IndicativePpmpController::class, 'store'])
                ->middleware(['module.enabled:planning']);

            Route::get('/planning/indicative-ppmp/{ppmp}', [IndicativePpmpController::class, 'show'])
                ->middleware(['authorize:planning.ppmp.view,planning', 'module.enabled:planning']);

            Route::post('/planning/indicative-ppmp/{ppmp}/consolidate', [IndicativePpmpController::class, 'consolidate'])
                ->middleware(['module.enabled:planning']);

            Route::post('/planning/indicative-ppmp/{ppmp}/refresh', [IndicativePpmpController::class, 'refresh'])
                ->middleware(['module.enabled:planning']);

            Route::post('/planning/indicative-ppmp/{ppmp}/revise', [IndicativePpmpController::class, 'revise'])
                ->middleware(['authorize:planning.ppmp.revise,planning', 'module.enabled:planning']);

            Route::get('/planning/budget-calls/{budgetCall}/bp202-wfp', [Bp202WfpController::class, 'showForBudgetCall'])
                ->middleware(['authorize:planning.bp202.view,planning', 'module.enabled:planning']);

            Route::post('/planning/budget-calls/{budgetCall}/bp202-wfp/generate', [Bp202WfpController::class, 'generate'])
                ->middleware(['authorize:planning.bp202.generate,planning', 'module.enabled:planning']);

            Route::get('/planning/bp202-wfp/{package}', [Bp202WfpController::class, 'show'])
                ->middleware(['authorize:planning.bp202.view,planning', 'module.enabled:planning']);

            Route::get('/planning/budget-calls/{budgetCall}/ranking', [ProjectRankingController::class, 'showForBudgetCall'])
                ->middleware(['authorize:planning.ranking.view,planning', 'module.enabled:planning']);

            Route::post('/planning/budget-calls/{budgetCall}/ranking', [ProjectRankingController::class, 'store'])
                ->middleware(['authorize:planning.ranking.create,planning', 'module.enabled:planning']);

            Route::get('/planning/rankings/{ranking}', [ProjectRankingController::class, 'show'])
                ->middleware(['authorize:planning.ranking.view,planning', 'module.enabled:planning']);

            Route::put('/planning/rankings/{ranking}/entries', [ProjectRankingController::class, 'recordEntries'])
                ->middleware(['authorize:planning.ranking.record,planning', 'module.enabled:planning']);

            Route::post('/planning/rankings/{ranking}/complete', [ProjectRankingController::class, 'complete'])
                ->middleware(['authorize:planning.ranking.complete,planning', 'module.enabled:planning']);

            Route::get('/planning/rankings/{ranking}/selections', [HopeSelectionController::class, 'index'])
                ->middleware(['authorize:planning.selection.view,planning', 'module.enabled:planning']);

            Route::post('/planning/rankings/{ranking}/selections', [HopeSelectionController::class, 'store'])
                ->middleware(['authorize:planning.selection.record,planning', 'module.enabled:planning']);

            Route::get('/planning/budget-calls/{budgetCall}/indicative-app', [IndicativeAppController::class, 'index'])
                ->middleware(['authorize:planning.app.view,planning', 'module.enabled:planning']);

            Route::post('/planning/budget-calls/{budgetCall}/indicative-app', [IndicativeAppController::class, 'store'])
                ->middleware(['authorize:planning.app.generate,planning', 'module.enabled:planning']);

            Route::get('/planning/indicative-app/{app}', [IndicativeAppController::class, 'show'])
                ->middleware(['authorize:planning.app.view,planning', 'module.enabled:planning']);

            Route::post('/planning/indicative-app/{app}/transitions/{transition}', [IndicativeAppController::class, 'transition'])
                ->middleware(['module.enabled:planning']);

            Route::post('/planning/indicative-app/{app}/revise', [IndicativeAppController::class, 'revise'])
                ->middleware(['authorize:planning.app.generate,planning', 'module.enabled:planning']);

            Route::post('/planning/indicative-app/{app}/dbm-package', [DbmPackageController::class, 'store'])
                ->middleware(['authorize:planning.dbm_package.prepare,planning', 'module.enabled:planning']);

            Route::get('/planning/dbm-packages/{package}', [DbmPackageController::class, 'show'])
                ->middleware(['authorize:planning.app.view,planning', 'module.enabled:planning']);

            Route::post('/planning/dbm-packages/{package}/documents', [DbmPackageController::class, 'attachDocument'])
                ->middleware(['authorize:document.version.upload,document', 'module.enabled:planning']);

            Route::post('/planning/dbm-packages/{package}/external-submission', [DbmPackageController::class, 'recordExternalSubmission'])
                ->middleware(['authorize:planning.dbm_package.record_submission,planning', 'module.enabled:planning']);

            // Phase 2 — Budget Allocation and Final APP. Services check
            // permissions and office scope; transitions run through the workflow.
            Route::prefix('budget')->middleware(['module.enabled:budget'])->group(function (): void {
                Route::get('/workspace', [BudgetController::class, 'workspace']);

                Route::post('/funds', [BudgetController::class, 'createFund']);
                Route::patch('/funds/{fund}', [BudgetController::class, 'amendFund']);
                Route::post('/funds/{fund}/record', [BudgetController::class, 'recordFund']);
                Route::post('/funds/{fund}/documents', [BudgetController::class, 'fundDocument'])->middleware('authorize:document.version.upload,document');

                Route::post('/allocations', [BudgetController::class, 'createAllocation']);
                Route::patch('/allocations/{allocation}', [BudgetController::class, 'updateAllocation']);
                Route::post('/allocations/{allocation}/transitions/{transition}', [BudgetController::class, 'allocationTransition']);

                Route::post('/final-ppmps', [BudgetController::class, 'createFinalPpmp']);
                Route::post('/final-ppmps/{ppmp}/revise', [BudgetController::class, 'reviseFinalPpmp']);
                Route::patch('/final-ppmps/{ppmp}/items/{item}', [BudgetController::class, 'updateFinalPpmpItem']);
                Route::delete('/final-ppmps/{ppmp}/items/{item}', [BudgetController::class, 'removeFinalPpmpItem']);
                Route::post('/final-ppmps/{ppmp}/transitions/{transition}', [BudgetController::class, 'finalPpmpTransition']);
                Route::post('/final-ppmps/{ppmp}/documents', [BudgetController::class, 'finalPpmpDocument'])->middleware('authorize:document.version.upload,document');

                Route::post('/final-apps', [BudgetController::class, 'consolidateFinalApp']);
                Route::post('/final-apps/{app}/transitions/{transition}', [BudgetController::class, 'finalAppTransition']);
                Route::post('/final-apps/{app}/documents', [BudgetController::class, 'finalAppDocument'])->middleware('authorize:document.version.upload,document');
            });
        });

        Route::post('/platform/commands/echo', [CommandProbeController::class, 'echo'])
            ->middleware(RequireIdempotencyKey::class);
    });

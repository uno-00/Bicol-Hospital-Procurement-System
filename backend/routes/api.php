<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Audit\AuditEventController;
use App\Http\Controllers\Api\V1\Budget\BudgetController;
use App\Http\Controllers\Api\V1\Procurement\BacMycaController;
use App\Http\Controllers\Api\V1\Procurement\BacProceedingsController;
use App\Http\Controllers\Api\V1\Procurement\ContractImplementationController;
use App\Http\Controllers\Api\V1\Reporting\ReportController;
use App\Http\Controllers\Api\V1\Procurement\BiddingController;
use App\Http\Controllers\Api\V1\Procurement\ProcurementActivityController;
use App\Http\Controllers\Api\V1\Procurement\PurchaseRequestController;
use App\Http\Controllers\Api\V1\Procurement\SupplierController;
use App\Http\Controllers\Api\V1\Procurement\SupplierPortalController;
use App\Http\Controllers\Api\V1\CommandProbeController;
use App\Http\Controllers\Api\V1\Identity\AuthorizationProbeController;
use App\Http\Controllers\Api\V1\Identity\InternalAuthController;
use App\Http\Controllers\Api\V1\Identity\UserAdministrationController;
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
            Route::post('/password/forgot', [InternalAuthController::class, 'forgotPassword'])->middleware('throttle:auth');
            Route::post('/password/reset', [InternalAuthController::class, 'resetPassword'])->middleware('throttle:auth');
            Route::get('/me', [InternalAuthController::class, 'me'])->middleware(['auth:internal', 'guard.internal']);
            Route::post('/step-up', [InternalAuthController::class, 'stepUp'])->middleware(['auth:internal', 'guard.internal', 'throttle:auth']);
        });

        Route::prefix('supplier/auth')->group(function (): void {
            Route::post('/login', [SupplierAuthController::class, 'login'])
                ->middleware('throttle:auth');
            Route::post('/logout', [SupplierAuthController::class, 'logout'])->middleware('auth:supplier');
            Route::get('/me', [SupplierAuthController::class, 'me'])->middleware(['auth:supplier', 'guard.supplier']);
        });

        Route::middleware(['auth:internal', 'guard.internal', 'idempotent'])->group(function (): void {
            Route::get('/admin/platform/workspace', [ModuleController::class, 'workspace']);

            Route::patch('/admin/modules/{code}', [ModuleController::class, 'toggle'])
                ->middleware(['throttle:sensitive', 'authorize:admin.module.toggle,admin']);

            Route::get('/admin/modules', [ModuleController::class, 'index'])
                ->middleware('authorize:admin.module.view,admin');

            Route::get('/directory', [UserAdministrationController::class, 'directory']);

            Route::get('/settings', [\App\Http\Controllers\Api\V1\Policy\SettingsController::class, 'index']);

            Route::put('/admin/settings/{code}', [\App\Http\Controllers\Api\V1\Policy\SettingsController::class, 'update'])
                ->middleware(['throttle:sensitive', 'authorize:policy.version.activate,policy', 'stepup:policy.version.activate', 'module.enabled:policy']);

            Route::post('/admin/offices', [\App\Http\Controllers\Api\V1\Identity\OrganizationController::class, 'storeOffice'])
                ->middleware(['throttle:sensitive', 'authorize:identity.office.manage,identity', 'module.enabled:identity']);

            Route::patch('/admin/offices/{office:code}', [\App\Http\Controllers\Api\V1\Identity\OrganizationController::class, 'updateOffice'])
                ->middleware(['throttle:sensitive', 'authorize:identity.office.manage,identity', 'module.enabled:identity']);

            Route::post('/admin/roles', [\App\Http\Controllers\Api\V1\Identity\OrganizationController::class, 'storeRole'])
                ->middleware(['throttle:sensitive', 'authorize:identity.role.manage,identity', 'module.enabled:identity']);

            // Changing what a role may do is as sensitive as assigning it: same password confirmation.
            Route::put('/admin/roles/{role:code}/permissions', [\App\Http\Controllers\Api\V1\Identity\OrganizationController::class, 'setRolePermissions'])
                ->middleware(['throttle:sensitive', 'authorize:identity.role.manage,identity', 'stepup:identity.role.assign', 'module.enabled:identity']);

            Route::get('/signatories', [\App\Http\Controllers\Api\V1\Identity\SignatoryController::class, 'index']);

            Route::post('/admin/signatories', [\App\Http\Controllers\Api\V1\Identity\SignatoryController::class, 'store'])
                ->middleware(['throttle:sensitive', 'authorize:identity.role.assign,identity', 'stepup:identity.role.assign', 'module.enabled:identity']);

            Route::post('/admin/signatories/{designation}/end', [\App\Http\Controllers\Api\V1\Identity\SignatoryController::class, 'end'])
                ->middleware(['throttle:sensitive', 'authorize:identity.role.assign,identity', 'stepup:identity.role.assign', 'module.enabled:identity']);

            Route::get('/admin/identity/workspace', [UserAdministrationController::class, 'workspace'])
                ->middleware(['authorize:identity.user.view,identity', 'module.enabled:identity']);

            Route::post('/admin/users', [UserAdministrationController::class, 'store'])
                ->middleware(['authorize:identity.user.create,identity', 'module.enabled:identity']);

            Route::patch('/admin/users/{user}', [UserAdministrationController::class, 'update'])
                ->middleware(['authorize:identity.user.update,identity', 'module.enabled:identity']);

            Route::post('/admin/users/{user}/password-reset', [UserAdministrationController::class, 'resetPassword'])
                ->middleware(['throttle:sensitive', 'authorize:identity.user.update,identity', 'module.enabled:identity']);

            Route::post('/auth/password', [UserAdministrationController::class, 'changeOwnPassword'])
                ->middleware(['throttle:auth']);

            Route::post('/admin/users/{user}/status', [UserAdministrationController::class, 'status'])
                ->middleware(['authorize:identity.user.view,identity', 'module.enabled:identity']);

            Route::post('/admin/users/{user}/roles', [UserAdministrationController::class, 'assignRole'])
                ->middleware(['throttle:sensitive', 'authorize:identity.role.assign,identity', 'stepup:identity.role.assign', 'module.enabled:identity']);

            Route::post('/admin/users/{user}/roles/{assignment}/end', [UserAdministrationController::class, 'endRole'])
                ->middleware(['throttle:sensitive', 'authorize:identity.role.assign,identity', 'stepup:identity.role.assign', 'module.enabled:identity']);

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

            Route::post('/reference-lists/{code}/items/{itemCode}/end', [ReferenceListController::class, 'endItem'])
                ->middleware(['authorize:policy.reference.manage,policy', 'module.enabled:policy']);

            Route::post('/calendars/{code}/entries/{entry}/withdraw', [CalendarController::class, 'withdrawEntry'])
                ->middleware(['authorize:policy.calendar.manage,policy', 'module.enabled:policy']);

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

            /* ------------------------- Phase 2.5 and Phase 3 (commands check permission and scope) */

            Route::get('/procurement/workspace', [ProcurementActivityController::class, 'workspace'])->middleware('module.enabled:procurement');

            Route::prefix('procurement')->middleware(['module.enabled:procurement'])->group(function (): void {
                Route::post('/purchase-requests', [PurchaseRequestController::class, 'store']);
                Route::patch('/purchase-requests/{pr}', [PurchaseRequestController::class, 'update']);
                Route::post('/purchase-requests/{pr}/documents', [PurchaseRequestController::class, 'document'])->middleware('authorize:document.version.upload,document');
                Route::post('/purchase-requests/{pr}/transitions/{transition}', [PurchaseRequestController::class, 'transitionPr']);

                Route::post('/activities', [ProcurementActivityController::class, 'store']);
                Route::post('/activities/{activity}/transitions/{transition}', [ProcurementActivityController::class, 'transitionActivity']);
                Route::post('/activities/{activity}/documents', [ProcurementActivityController::class, 'document'])->middleware('authorize:document.version.upload,document');
                Route::post('/activities/{activity}/mode-decision', [ProcurementActivityController::class, 'modeDecision']);
                Route::post('/activities/{activity}/calendar', [ProcurementActivityController::class, 'addEvent']);
                Route::post('/calendar-events/{event}/move', [ProcurementActivityController::class, 'moveEvent']);
                Route::post('/calendar-events/{event}/complete', [ProcurementActivityController::class, 'completeEvent']);
                Route::post('/activities/{activity}/postings', [ProcurementActivityController::class, 'posting']);
                Route::post('/activities/{activity}/bulletins', [ProcurementActivityController::class, 'bulletin']);
                Route::post('/activities/{activity}/clarifications', [ProcurementActivityController::class, 'clarification']);
                Route::post('/clarifications/{clarification}/answer', [ProcurementActivityController::class, 'answer']);
                Route::post('/activities/{activity}/assignments', [ProcurementActivityController::class, 'assign'])->middleware('module.enabled:bac');
                Route::post('/assignments/{assignment}/release', [ProcurementActivityController::class, 'release'])->middleware('module.enabled:bac');
            });

            Route::prefix('budget')->middleware(['module.enabled:budget'])->group(function (): void {
                Route::post('/purchase-requests/{pr}/caf', [PurchaseRequestController::class, 'prepareCaf']);
                Route::post('/cafs/{caf}/issue', [PurchaseRequestController::class, 'issueCaf'])->middleware('throttle:sensitive');
                Route::post('/cafs/{caf}/supersede', [PurchaseRequestController::class, 'supersedeCaf']);
                Route::get('/cafs/{caf}/print', [PurchaseRequestController::class, 'printCaf']);
            });

            Route::prefix('bidding')->middleware(['module.enabled:bidding'])->group(function (): void {
                Route::post('/activities/{activity}/close-intake', [BiddingController::class, 'closeIntake']);
                Route::post('/activities/{activity}/attendance', [BiddingController::class, 'attendance']);
                Route::post('/activities/{activity}/observers', [BiddingController::class, 'observer']);
                Route::post('/activities/{activity}/observer-invitations', [BiddingController::class, 'observerInvitation']);
                Route::post('/activities/{activity}/video', [BiddingController::class, 'video']);
                Route::post('/activities/{activity}/opening-record', [BiddingController::class, 'supersedeOpeningRecord']);
                Route::get('/submissions/{submission}', [BiddingController::class, 'contents'])->middleware('throttle:sensitive');
                Route::get('/submissions/{submission}/files/{file}', [BiddingController::class, 'file'])->middleware('throttle:sensitive');
                Route::post('/activities/{activity}/submissions/{submission}/evaluation', [BiddingController::class, 'evaluate']);
                Route::post('/activities/{activity}/abstract', [BiddingController::class, 'abstract']);
                Route::post('/activities/{activity}/ranking', [BiddingController::class, 'ranking']);
                Route::post('/post-qualifications/{postQual}/findings', [BiddingController::class, 'postQualFindings']);
                Route::post('/post-qualifications/{postQual}/decision', [BiddingController::class, 'postQualDecision']);
                Route::post('/activities/{activity}/protests', [BiddingController::class, 'protest']);
                Route::post('/protests/{protest}/resolve', [BiddingController::class, 'resolveProtest']);
                Route::post('/activities/{activity}/resolution', [BiddingController::class, 'resolution']);
                Route::post('/awards/{award}/conflict-check', [BiddingController::class, 'conflictCheck']);
                Route::post('/awards/{award}/noa-receipt', [BiddingController::class, 'noaReceipt']);
                Route::post('/awards/{award}/philgeps-notice', [BiddingController::class, 'awardPosting']);
            });

            Route::prefix('contracts')->middleware(['module.enabled:contract'])->group(function (): void {
                Route::post('/from-activity/{activity}', [BiddingController::class, 'createContract']);
                Route::patch('/{contract}', [BiddingController::class, 'updateContract']);
                Route::post('/{contract}/legal-review', [BiddingController::class, 'legalReview']);
                Route::post('/{contract}/signatures', [BiddingController::class, 'sign']);
                Route::post('/{contract}/performance-security', [BiddingController::class, 'security']);
                Route::post('/{contract}/performance-security/validate', [BiddingController::class, 'validateSecurity']);
                Route::post('/{contract}/ntp-receipt', [BiddingController::class, 'ntpReceipt']);
                Route::post('/{contract}/philgeps-notice', [BiddingController::class, 'contractPosting']);
            });

            Route::prefix('suppliers')->middleware(['module.enabled:supplier'])->group(function (): void {
                Route::post('/{supplier}/registration-decision', [SupplierController::class, 'decide']);
                Route::post('/documents/{document}/validation', [SupplierController::class, 'validateDocument']);
                Route::get('/documents/{document}/file', [SupplierController::class, 'documentFile'])->middleware('throttle:sensitive');
                Route::post('/{supplier}/eligibility', [SupplierController::class, 'eligibility']);
            });

            Route::prefix('bac')->middleware(['module.enabled:bac'])->group(function (): void {
                Route::post('/committees', [BacMycaController::class, 'createCommittee']);
                Route::post('/committees/{committee}/members', [BacMycaController::class, 'addMember']);
                Route::post('/memberships/{membership}/end', [BacMycaController::class, 'endMember']);
            });

            Route::prefix('myca')->middleware(['module.enabled:myca'])->group(function (): void {
                Route::post('/requests', [BacMycaController::class, 'createMyca']);
                Route::post('/requests/{myca}/issuance', [BacMycaController::class, 'stageIssuance']);
                Route::post('/requests/{myca}/transitions/{transition}', [BacMycaController::class, 'transitionMyca']);
            });

            /* ------------------------- Backend completion: BAC proceedings, Phase 6, Phase 5, search */

            Route::prefix('bac')->middleware(['module.enabled:bac'])->group(function (): void {
                Route::post('/meetings', [BacProceedingsController::class, 'scheduleMeeting']);
                Route::post('/meetings/{meeting}/attendance', [BacProceedingsController::class, 'attendance']);
                Route::post('/meetings/{meeting}/held', [BacProceedingsController::class, 'held']);
                Route::post('/meetings/{meeting}/cancel', [BacProceedingsController::class, 'cancel']);
                Route::post('/meetings/{meeting}/minutes', [BacProceedingsController::class, 'minutes']);
                Route::post('/resolutions', [BacProceedingsController::class, 'draftResolution']);
                Route::patch('/resolutions/{resolution}', [BacProceedingsController::class, 'updateResolution']);
                Route::post('/resolutions/{resolution}/transitions/{transition}', [BacProceedingsController::class, 'transitionResolution']);
            });

            Route::prefix('procurement')->middleware(['module.enabled:procurement'])->group(function (): void {
                Route::post('/assignments/{assignment}/declaration', [BacProceedingsController::class, 'declare'])->middleware('module.enabled:bac');
                Route::post('/activities/{activity}/suspend', [BacProceedingsController::class, 'suspend']);
                Route::post('/activities/{activity}/resume', [BacProceedingsController::class, 'resume']);
            });

            Route::prefix('contracts')->middleware(['module.enabled:contract'])->group(function (): void {
                Route::post('/{contract}/milestones', [ContractImplementationController::class, 'milestone']);
                Route::post('/{contract}/deliveries', [ContractImplementationController::class, 'delivery']);
                Route::post('/deliveries/{delivery}/inspection', [ContractImplementationController::class, 'inspection']);
                Route::post('/deliveries/{delivery}/acceptance', [ContractImplementationController::class, 'acceptance']);
                Route::post('/{contract}/variations', [ContractImplementationController::class, 'variation']);
                Route::post('/{contract}/payments', [ContractImplementationController::class, 'payment']);
                Route::post('/payments/{payment}/status', [ContractImplementationController::class, 'paymentStatus']);
                Route::post('/{contract}/closeout', [ContractImplementationController::class, 'closeout']);
                Route::post('/{contract}/rating', [ContractImplementationController::class, 'rating']);
            });

            Route::prefix('reports')->middleware(['module.enabled:reporting'])->group(function (): void {
                Route::get('/', [ReportController::class, 'catalog']);
                Route::get('/runs', [ReportController::class, 'history']);
                Route::get('/{code}', [ReportController::class, 'run'])->middleware('throttle:sensitive');
            });

            Route::get('/dashboard', [ReportController::class, 'dashboard'])->middleware('module.enabled:reporting');
            Route::get('/dashboard/management', [ReportController::class, 'managementDashboard'])->middleware('module.enabled:reporting');
            Route::get('/search', [ReportController::class, 'search']);
        });

        /* -------------------------------------- Supplier portal (separate supplier guard) */

        Route::get('/public/opportunities', [SupplierPortalController::class, 'publicOpportunities'])->middleware('module.enabled:procurement');
        Route::get('/public/opportunities/{activity}', [SupplierPortalController::class, 'publicOpportunity'])->middleware('module.enabled:procurement');
        Route::post('/supplier/email/verify', [SupplierPortalController::class, 'verifyEmail'])->middleware(['throttle:auth', 'module.enabled:supplier']);
        Route::post('/supplier/password/forgot', [SupplierPortalController::class, 'forgotPassword'])->middleware(['throttle:auth', 'module.enabled:supplier']);
        Route::post('/supplier/password/reset', [SupplierPortalController::class, 'resetPassword'])->middleware(['throttle:auth', 'module.enabled:supplier']);


        Route::post('/supplier/register', [SupplierPortalController::class, 'register'])->middleware(['throttle:auth', 'module.enabled:supplier']);
        Route::get('/supplier/opportunities', [SupplierPortalController::class, 'opportunities'])->middleware('module.enabled:procurement');

        Route::prefix('supplier')->middleware(['auth:supplier', 'guard.supplier', 'module.enabled:supplier', 'idempotent'])->group(function (): void {
            Route::get('/profile', [SupplierPortalController::class, 'profile']);
            Route::patch('/profile', [SupplierPortalController::class, 'updateProfile']);
            Route::post('/beneficial-ownership', [SupplierPortalController::class, 'declareBeneficialOwners']);
            Route::post('/documents', [SupplierPortalController::class, 'document']);
            Route::post('/registration/submit', [SupplierPortalController::class, 'submit']);
            Route::post('/opportunities/{activity}/bids', [SupplierPortalController::class, 'submitBid'])->middleware(['throttle:sensitive', 'module.enabled:bidding']);
            Route::post('/bids/{submission}/withdraw', [SupplierPortalController::class, 'withdraw']);
            Route::get('/bids', [SupplierPortalController::class, 'receipts']);
            Route::post('/email/resend', [SupplierPortalController::class, 'resendVerification']);
            Route::post('/opportunities/{activity}/join', [SupplierPortalController::class, 'join']);
            Route::get('/participations', [SupplierPortalController::class, 'participations']);
            Route::post('/opportunities/{activity}/clarifications', [SupplierPortalController::class, 'ask']);
            Route::get('/notices', [SupplierPortalController::class, 'notices']);
            Route::post('/notices/{notice}/read', [SupplierPortalController::class, 'readNotice']);
        });

        Route::post('/platform/commands/echo', [CommandProbeController::class, 'echo'])
            ->middleware(RequireIdempotencyKey::class);
    });

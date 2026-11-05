<?php

namespace App\Providers;

use App\Application\Identity\StepUp\NullStepUpAuthProvider;
use App\Application\Identity\StepUp\PasswordReconfirmStepUpProvider;
use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Application\Audit\AuditEventRecorder;
use App\Application\Document\DocumentVersionService;
use App\Application\Document\UploadValidator;
use App\Application\Identity\AuthorizationPipeline;
use App\Domain\Document\DocumentScanner;
use App\Domain\Document\DocumentStorage;
use App\Domain\Workflow\Gates\GateRegistry;
use App\Infrastructure\Document\ClamAvDocumentScanner;
use App\Infrastructure\Document\FilesystemDocumentStorage;
use App\Infrastructure\Document\NullDocumentScanner;
use App\Application\Planning\IndicativeAppTransitionSideEffect;
use App\Application\Planning\PlanningProposalTransitionSideEffect;
use App\Application\Budget\BudgetTransitionSideEffect;
use App\Infrastructure\Workflow\Gates\AllocationLinesValidGate;
use App\Infrastructure\Workflow\Gates\EpaRuleGate;
use App\Infrastructure\Workflow\Gates\FinalAppSourcesCurrentGate;
use App\Infrastructure\Workflow\Gates\FinalPpmpWithinAllocationGate;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Infrastructure\Workflow\Gates\AllowGate;
use App\Infrastructure\Workflow\Gates\BlockGate;
use App\Infrastructure\Workflow\Gates\BudgetCallOpenGate;
use App\Infrastructure\Workflow\Gates\OverrideRequiredGate;
use App\Infrastructure\Workflow\Gates\ProposalSubmissionReadyGate;
use App\Support\Clock;
use App\Support\SystemClock;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(Clock::class, SystemClock::class);
        $this->app->singleton(StepUpAuthProvider::class, fn ($app): StepUpAuthProvider => config('security.step_up.provider') === 'password_reconfirm'
            ? new PasswordReconfirmStepUpProvider($app->make(Clock::class), (int) config('security.step_up.ttl_seconds'), $app->isProduction())
            : new NullStepUpAuthProvider);

        $this->app->singleton(\App\Domain\Bidding\SealedBidVault::class, fn ($app): \App\Domain\Bidding\SealedBidVault => match (config('bidding.key_custody')) {
            'local_test' => new \App\Infrastructure\Bidding\LocalTestVault((string) config('app.key'), $app->isProduction()),
            'dedicated_key' => new \App\Infrastructure\Bidding\DedicatedKeyVault((string) config('bidding.sealing_key')),
            default => new \App\Infrastructure\Bidding\UndecidedCustodyVault,
        });

        $this->app->singleton('document.storage', fn (): DocumentStorage => new FilesystemDocumentStorage(
            (string) config('documents.disk'),
        ));

        $this->app->singleton('document.quarantine_storage', fn (): DocumentStorage => new FilesystemDocumentStorage(
            (string) config('documents.quarantine_disk'),
        ));

        $this->app->singleton(DocumentStorage::class, fn ($app): DocumentStorage => $app->make('document.storage'));

        $this->app->singleton(DocumentVersionService::class, fn ($app): DocumentVersionService => new DocumentVersionService(
            $app->make(UploadValidator::class),
            $app->make('document.storage'),
            $app->make('document.quarantine_storage'),
            $app->make(DocumentScanner::class),
            $app->make(AuthorizationPipeline::class),
            $app->make(AuditEventRecorder::class),
            $app->make(Clock::class),
        ));

        $this->app->singleton(DocumentScanner::class, function (): DocumentScanner {
            return match (config('documents.scanner')) {
                'clamav' => new ClamAvDocumentScanner((string) config('documents.clamscan_binary')),
                default => new NullDocumentScanner,
            };
        });

        $this->app->singleton(UploadValidator::class, fn (): UploadValidator => new UploadValidator(
            (int) config('documents.max_size_bytes'),
            config('documents.allowed_extensions'),
        ));

        $this->app->singleton(function ($app): GateRegistry {
            $registry = new GateRegistry;
            $registry->register(new AllowGate);
            $registry->register(new BlockGate);
            $registry->register(new OverrideRequiredGate);
            $registry->register(new BudgetCallOpenGate);
            $registry->register($app->make(ProposalSubmissionReadyGate::class));
            $registry->register($app->make(EpaRuleGate::class));
            $registry->register($app->make(AllocationLinesValidGate::class));
            $registry->register($app->make(FinalPpmpWithinAllocationGate::class));
            $registry->register($app->make(FinalAppSourcesCurrentGate::class));

            foreach ($app->make(\App\Infrastructure\Workflow\Gates\ProcurementGates::class)->all() as $gate) {
                $registry->register($gate);
            }

            return $registry;
        });

        $this->app->when(WorkflowTransitionPipeline::class)
            ->needs('$sideEffects')
            ->give(fn ($app): array => [
                $app->make(PlanningProposalTransitionSideEffect::class),
                $app->make(IndicativeAppTransitionSideEffect::class),
                $app->make(BudgetTransitionSideEffect::class),
                $app->make(\App\Application\Procurement\ProcurementTransitionSideEffect::class),
            ]);
    }

    public function boot(): void
    {
        $this->configureRateLimiting();
    }

    private function configureRateLimiting(): void
    {
        // Sign-in attempts are counted per account and address, so staff behind
        // one hospital network address do not lock each other out. A looser cap
        // per address still stops one machine trying many accounts.
        RateLimiter::for('auth', function (Request $request): array {
            $max = (int) config('security.rate_limits.auth.max_attempts');
            $email = mb_strtolower(trim((string) $request->input('email')));
            // Step-up, email verification and password reset carry no email: count them
            // per signed-in user, or per endpoint, so unrelated people never share a bucket.
            $account = $email !== '' ? $email : ($request->user() !== null ? 'user:'.$request->user()::class.':'.$request->user()->getAuthIdentifier() : 'path:'.$request->path());

            return [
                Limit::perMinute($max)->by('account:'.$account.'|'.$request->ip()),
                Limit::perMinute($max * 10)->by('address:'.$request->ip()),
            ];
        });

        RateLimiter::for('sensitive', function (Request $request): Limit {
            return Limit::perMinute((int) config('security.rate_limits.sensitive.max_attempts'))
                ->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('api', function (Request $request): Limit {
            return Limit::perMinute((int) config('security.rate_limits.api.max_attempts'))
                ->by($request->user()?->id ?: $request->ip());
        });
    }
}

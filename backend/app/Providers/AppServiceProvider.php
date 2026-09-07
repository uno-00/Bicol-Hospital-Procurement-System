<?php

namespace App\Providers;

use App\Application\Identity\StepUp\NullStepUpAuthProvider;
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
use App\Infrastructure\Workflow\Gates\AllowGate;
use App\Infrastructure\Workflow\Gates\BlockGate;
use App\Infrastructure\Workflow\Gates\OverrideRequiredGate;
use App\Support\Clock;
use App\Support\SystemClock;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(Clock::class, SystemClock::class);
        $this->app->singleton(StepUpAuthProvider::class, NullStepUpAuthProvider::class);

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

        $this->app->singleton(function (): GateRegistry {
            $registry = new GateRegistry;
            $registry->register(new AllowGate);
            $registry->register(new BlockGate);
            $registry->register(new OverrideRequiredGate);

            return $registry;
        });
    }

    public function boot(): void
    {
        //
    }
}

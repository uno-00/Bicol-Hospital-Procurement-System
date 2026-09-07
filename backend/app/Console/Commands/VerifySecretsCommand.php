<?php

declare(strict_types=1);

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Symfony\Component\Process\Process;

final class VerifySecretsCommand extends Command
{
    protected $signature = 'security:verify-secrets {--strict : Fail on warnings suitable for production readiness checks}';

    protected $description = 'Verify environment secrets and unsafe production defaults.';

    /** @var list<string> */
    private array $errors = [];

    /** @var list<string> */
    private array $warnings = [];

    public function handle(): int
    {
        $this->checkAppKey();
        $this->checkDebugMode();
        $this->checkDefaultDatabasePassword();
        $this->checkEnvNotCommitted();
        $this->checkDocumentScannerProduction();

        foreach ($this->warnings as $warning) {
            $this->warn($warning);
        }

        foreach ($this->errors as $error) {
            $this->error($error);
        }

        if ($this->errors !== []) {
            $this->line('Secret verification failed.');

            return self::FAILURE;
        }

        if ($this->option('strict') && $this->warnings !== []) {
            $this->line('Secret verification failed in strict mode due to warnings.');

            return self::FAILURE;
        }

        $this->info('Secret verification passed.');

        return self::SUCCESS;
    }

    private function checkAppKey(): void
    {
        $key = (string) config('app.key');

        if ($key === '' || $key === 'base64:') {
            $this->errors[] = 'APP_KEY is missing. Run php artisan key:generate.';
        }
    }

    private function checkDebugMode(): void
    {
        if (app()->environment('production') && (bool) config('app.debug')) {
            $this->errors[] = 'APP_DEBUG must be false in production.';
        }
    }

    private function checkDefaultDatabasePassword(): void
    {
        if (! app()->environment('production')) {
            return;
        }

        $password = (string) env('DB_PASSWORD', '');

        if (in_array($password, ['', 'bpms_local', 'password', 'secret'], true)) {
            $this->errors[] = 'DB_PASSWORD appears to use a development default in production.';
        }
    }

    private function checkEnvNotCommitted(): void
    {
        if (! is_dir(base_path('../.git'))) {
            return;
        }

        $process = new Process(['git', 'ls-files', '--error-unmatch', '.env'], base_path('..'));
        $process->run();

        if ($process->isSuccessful()) {
            $this->errors[] = 'A .env file is tracked by git. Remove it and rotate exposed secrets.';
        }
    }

    private function checkDocumentScannerProduction(): void
    {
        if (! app()->environment('production')) {
            return;
        }

        if (config('documents.scanner') === 'null') {
            $this->warnings[] = 'DOCUMENTS_SCANNER=null in production. Configure ClamAV before go-live.';
        }
    }
}

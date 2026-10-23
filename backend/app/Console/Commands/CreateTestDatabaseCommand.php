<?php

declare(strict_types=1);

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;

/**
 * Creates the local test database (for testing/setup.bat) with the MySQL account
 * already in backend/.env. Only names ending in "_test" or "_e2e" are accepted, so
 * it never touches a working database.
 */
final class CreateTestDatabaseCommand extends Command
{
    protected $signature = 'bpms:create-test-database {name=bpms_test}';

    protected $description = 'Create a local test database (name must end in _test or _e2e).';

    public function handle(): int
    {
        $name = (string) $this->argument('name');

        if (! app()->environment(['local', 'testing']) || ! preg_match('/^[A-Za-z0-9_]+_(test|e2e)$/', $name)) {
            $this->error("Refused: only a local environment, and only a database name ending in _test or _e2e ('{$name}').");

            return self::FAILURE;
        }

        $app = config('database.connections.mysql');
        $create = "CREATE DATABASE IF NOT EXISTS `{$name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci";

        // First with the app's own account; it may not be allowed to create databases.
        try {
            $this->server('bpms_server', $app)->statement($create);
            $this->info("Database {$name} is ready.");

            return self::SUCCESS;
        } catch (\Throwable) {
            // Fall through to the MySQL root account.
        }

        // Then as root (the portable MySQL has no root password; otherwise set BPMS_MYSQL_ROOT_PASSWORD),
        // giving the app's account access to this database only.
        try {
            $root = $this->server('bpms_root', [...$app, 'username' => 'root', 'password' => (string) env('BPMS_MYSQL_ROOT_PASSWORD', '')]);
            $root->statement($create);

            foreach ($root->select('SELECT host FROM mysql.user WHERE user = ?', [$app['username']]) as $row) {
                // GRANT takes no bound parameters; quote the account with the driver.
                $pdo = $root->getPdo();
                $root->statement("GRANT ALL PRIVILEGES ON `{$name}`.* TO ".$pdo->quote($app['username']).'@'.$pdo->quote($row->host));
            }
        } catch (\Throwable $error) {
            $this->error('Could not create the database: '.$error->getMessage());
            $this->line('Check that MySQL is running. If your MySQL root account has a password, set BPMS_MYSQL_ROOT_PASSWORD before running the setup.');

            return self::FAILURE;
        }

        $this->info("Database {$name} is ready, with access for '{$app['username']}'.");

        return self::SUCCESS;
    }

    /** A connection to the MySQL server with no database selected, since this one may not exist yet. */
    private function server(string $name, array $settings): Connection
    {
        config(["database.connections.{$name}" => [...$settings, 'database' => null]]);
        DB::purge($name);

        return DB::connection($name);
    }
}

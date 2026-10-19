<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            IdentityFoundationSeeder::class,
            AuditFoundationSeeder::class,
            WorkflowFoundationSeeder::class,
            PolicyFoundationSeeder::class,
            DocumentFoundationSeeder::class,
            NotificationFoundationSeeder::class,
            BudgetFoundationSeeder::class,
            ProcurementFoundationSeeder::class,
            PlanningFoundationSeeder::class,
            DirectorySeeder::class,
        ]);
    }
}

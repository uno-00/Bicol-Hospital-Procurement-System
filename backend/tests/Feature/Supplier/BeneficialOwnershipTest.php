<?php

declare(strict_types=1);

namespace Tests\Feature\Supplier;

use App\Models\AuditEvent;
use App\Models\BeneficialOwnershipDeclaration;
use Illuminate\Database\QueryException;
use Tests\Support\Procurement\ProcurementTestCase;

/** IRR Sec. 82: a supplier declares its beneficial owners; legal staff see them, others do not. */
final class BeneficialOwnershipTest extends ProcurementTestCase
{
    public function test_a_declaration_is_kept_whole_and_shown_only_to_permitted_staff(): void
    {
        $this->configureProcurementRules();
        $account = $this->eligibleSupplier('Owned Corp.', 'owned@example.test');
        $this->app['auth']->forgetGuards();
        $this->actingAs($account, 'supplier');
        $owner = ['name' => 'Juan Dela Cruz', 'nationality' => 'Filipino', 'ownership_percent' => 60, 'control' => 'shareholding'];

        $this->postJson('/api/v1/supplier/beneficial-ownership', ['owners' => [$owner, [...$owner, 'name' => 'Maria Santos']]])
            ->assertUnprocessable()->assertJsonPath('error.code', 'OWNERSHIP_OVER_100');
        $this->postJson('/api/v1/supplier/beneficial-ownership', ['owners' => [$owner]])->assertCreated();
        $this->getJson('/api/v1/supplier/profile')->assertOk()->assertJsonPath('data.beneficial_owners.0.name', 'Juan Dela Cruz');
        $this->assertTrue(AuditEvent::query()->where('action', 'supplier.beneficial_ownership.declared')->exists());

        $this->app['auth']->forgetGuards();
        $legal = collect($this->as($this->legal)->getJson('/api/v1/procurement/workspace')->assertOk()->json('data.collections.suppliers'))->firstWhere('id', (string) $account->supplier_id);
        $this->assertSame('Juan Dela Cruz', $legal['beneficialOwners'][0]['name']);
        $twg = collect($this->as($this->twg)->getJson('/api/v1/procurement/workspace')->assertOk()->json('data.collections.suppliers'))->firstWhere('id', (string) $account->supplier_id);
        $this->assertSame([], $twg['beneficialOwners'] ?? []);

        $this->expectException(QueryException::class);
        BeneficialOwnershipDeclaration::query()->update(['owners' => []]);
    }
}

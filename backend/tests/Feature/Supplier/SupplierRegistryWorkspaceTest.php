<?php

declare(strict_types=1);

namespace Tests\Feature\Supplier;

use App\Models\AuditEvent;
use App\Models\Supplier;
use App\Models\SupplierDocument;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Procurement\ProcurementTestCase;

/** What the staff supplier screens read and open in connected mode. */
final class SupplierRegistryWorkspaceTest extends ProcurementTestCase
{
    #[Test]
    public function the_workspace_carries_the_profile_documents_reviews_and_required_list(): void
    {
        $this->configureProcurementRules();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/supplier/register', [
            'legal_name' => 'Profile Fields Inc.', 'tin' => '111-222-333-000', 'organization_type' => 'Corporation', 'address' => 'Panganiban Drive',
            'city' => 'Naga City', 'province' => 'Camarines Sur', 'category' => 'Medical Equipment', 'contact_name' => 'Maria Santos', 'contact_position' => 'General Manager',
            'year_established' => 2004, 'email' => 'fields@example.test', 'password' => 'a-long-test-password',
        ])->assertCreated();
        $this->postJson('/api/v1/supplier/register', ['legal_name' => 'Bad Year', 'tin' => '1', 'organization_type' => 'Corporation', 'address' => 'x', 'contact_name' => 'x', 'year_established' => 'old', 'email' => 'bad@example.test', 'password' => 'a-long-test-password'])
            ->assertUnprocessable();

        $account = $this->eligibleSupplier('Reviewed Supplier', 'reviewed@example.test');
        $row = collect($this->as($this->bacSecretariat)->getJson('/api/v1/procurement/workspace')->assertOk()->json('data.collections.suppliers'))->firstWhere('legalName', 'Profile Fields Inc.');
        $this->assertSame(['Naga City', 'Camarines Sur', 'Medical Equipment', 'General Manager', 2004], [$row['city'], $row['province'], $row['category'], $row['contactPosition'], $row['yearEstablished']]);

        $collections = $this->as($this->bacSecretariat)->getJson('/api/v1/procurement/workspace')->json('data.collections');
        $reviewed = collect($collections['suppliers'])->firstWhere('id', (string) $account->supplier_id);
        $this->assertSame('approved', $reviewed['status']);
        $this->assertNotNull($reviewed['approvedAt']);
        $this->assertSame(1, $reviewed['documents'][0]['version']);
        $this->assertSame(64, strlen($reviewed['documents'][0]['sha256']));
        $this->assertNotNull($reviewed['documents'][0]['reviewedBy']);
        $this->assertNotEmpty($reviewed['history']);
        $this->assertSame(['business_permit', 'tax_clearance'], array_column($collections['supplierRequirements'], 'code'));
    }

    #[Test]
    public function staff_open_a_clean_supplier_file_only_with_permission_and_every_access_is_audited(): void
    {
        $this->configureProcurementRules();
        $account = $this->eligibleSupplier('File Supplier', 'file@example.test');
        $document = SupplierDocument::query()->where('supplier_id', $account->supplier_id)->firstOrFail();

        $response = $this->as($this->bacSecretariat)->get("/api/v1/suppliers/documents/{$document->id}/file");
        $response->assertOk();
        $this->assertStringStartsWith('%PDF', $response->getContent());
        $this->assertSame(1, AuditEvent::query()->where('action', 'supplier.document.downloaded')->where('entity_id', $document->id)->count());

        $this->as($this->proponent)->getJson("/api/v1/suppliers/documents/{$document->id}/file")->assertForbidden();

        $document->forceFill(['scan_result' => 'infected'])->saveQuietly();
        $this->as($this->bacSecretariat)->getJson("/api/v1/suppliers/documents/{$document->id}/file")->assertUnprocessable()->assertJsonPath('error.code', 'DOCUMENT_NOT_CLEAN');
        $this->assertSame(1, AuditEvent::query()->where('action', 'supplier.document.downloaded')->count());
        $this->assertTrue(Supplier::query()->whereKey($account->supplier_id)->exists());
    }
}

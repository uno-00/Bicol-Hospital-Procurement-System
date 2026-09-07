<?php

declare(strict_types=1);

namespace Tests\Feature\Document;

use App\Domain\Document\DocumentVersionStatus;
use App\Models\AuditEvent;
use App\Models\DocumentAccessEvent;
use App\Models\DocumentVersion;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOfficeScope;
use App\Models\UserRole;
use App\Domain\Identity\OfficeScopeType;
use Database\Seeders\DocumentFoundationSeeder;
use Database\Seeders\IdentityFoundationSeeder;
use Database\Seeders\WorkflowFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

final class DocumentFoundationTest extends TestCase
{
    use RefreshDatabase;

    private User $uploader;

    private User $approver;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('documents');
        Storage::fake('documents_quarantine');

        $this->seed(IdentityFoundationSeeder::class);
        $this->seed(WorkflowFoundationSeeder::class);
        $this->seed(DocumentFoundationSeeder::class);

        $this->uploader = User::query()->where('email', 'planner@bpms.local')->firstOrFail();
        $this->approver = User::factory()->create([
            'email' => 'docapprover@bpms.local',
            'office_id' => $this->uploader->office_id,
        ]);

        $this->assignRole($this->uploader, 'document_uploader', [
            'document.probe.create',
            'document.probe.view',
            'document.version.upload',
            'document.version.download',
        ]);

        $this->assignRole($this->approver, 'document_approver', [
            'document.probe.view',
            'document.version.approve',
            'document.version.download',
            'document.access_log.view',
        ]);
    }

    #[Test]
    public function clean_upload_becomes_draft_after_scan(): void
    {
        $probeId = $this->createProbe();

        $response = $this->uploadPdf($probeId);

        $response->assertCreated()
            ->assertJsonPath('data.version.status', DocumentVersionStatus::Draft->value)
            ->assertJsonPath('data.version.scan_result', 'clean');

        Storage::disk('documents')->assertExists(
            DocumentVersion::query()->value('object_key'),
        );
    }

    #[Test]
    public function infected_upload_is_quarantined(): void
    {
        $probeId = $this->createProbe();

        $file = UploadedFile::fake()->createWithContent(
            'eicar.pdf',
            "%PDF-1.4\nX5O!P%@AP[4\\PZX54(P^)7CC)7}\$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!\$H+H*",
            'application/pdf',
        );

        $this->actingAs($this->uploader, 'internal');

        $this->postJson('/api/v1/platform/documents/probes/'.$probeId.'/versions', [
            'file' => $file,
        ])->assertCreated()
            ->assertJsonPath('data.version.status', DocumentVersionStatus::Quarantined->value)
            ->assertJsonPath('data.version.scan_result', 'infected');
    }

    #[Test]
    public function invalid_file_type_is_rejected(): void
    {
        $probeId = $this->createProbe();
        $file = UploadedFile::fake()->create('script.exe', 100, 'application/octet-stream');

        $this->actingAs($this->uploader, 'internal');

        $this->postJson('/api/v1/platform/documents/probes/'.$probeId.'/versions', [
            'file' => $file,
        ])->assertUnprocessable()
            ->assertJsonPath('error.code', 'UPLOAD_TYPE_NOT_ALLOWED');
    }

    #[Test]
    public function submit_and_approve_flow_locks_version(): void
    {
        $probeId = $this->createProbe();
        $this->uploadPdf($probeId);

        $version = DocumentVersion::query()->firstOrFail();

        $this->actingAs($this->uploader, 'internal');

        $this->postJson('/api/v1/platform/documents/probes/'.$probeId.'/submit', [], [
            'If-Match' => '"'.$version->record_version.'"',
            'X-Workflow-If-Match' => '"1"',
        ])->assertOk()
            ->assertJsonPath('data.version.status', DocumentVersionStatus::PendingApproval->value)
            ->assertJsonPath('data.workflow.current_state', 'pending_approval');

        $version->refresh();

        $this->actingAs($this->approver, 'internal');

        $this->postJson('/api/v1/platform/documents/probes/'.$probeId.'/approve', [], [
            'If-Match' => '"'.$version->record_version.'"',
            'X-Workflow-If-Match' => '"2"',
        ])->assertOk()
            ->assertJsonPath('data.version.status', DocumentVersionStatus::Approved->value)
            ->assertJsonPath('data.workflow.current_state', 'approved');

        $this->assertTrue(
            AuditEvent::query()->where('action', 'document.version.approved')->exists(),
        );
    }

    #[Test]
    public function approved_version_can_be_superseded_without_overwriting_history(): void
    {
        $probeId = $this->createProbe();
        $this->uploadPdf($probeId);
        $version = DocumentVersion::query()->firstOrFail();

        $this->actingAs($this->uploader, 'internal');
        $this->postJson('/api/v1/platform/documents/probes/'.$probeId.'/submit', [], [
            'If-Match' => '"'.$version->record_version.'"',
            'X-Workflow-If-Match' => '"1"',
        ])->assertOk();

        $version->refresh();

        $this->actingAs($this->approver, 'internal');
        $this->postJson('/api/v1/platform/documents/probes/'.$probeId.'/approve', [], [
            'If-Match' => '"'.$version->record_version.'"',
            'X-Workflow-If-Match' => '"2"',
        ])->assertOk();

        $approvedId = $version->id;

        $this->actingAs($this->uploader, 'internal');
        $upload = $this->uploadPdf($probeId, supersedeReason: 'Corrected annex page');
        $secondVersionId = $upload->json('data.version.id');
        $secondVersion = DocumentVersion::query()->findOrFail($secondVersionId);

        $probe = \App\Models\PlatformDocumentProbe::query()->findOrFail($probeId);
        $workflowVersion = (int) $probe->workflowInstance->record_version;

        $this->postJson('/api/v1/platform/documents/probes/'.$probeId.'/submit', [], [
            'If-Match' => '"'.$secondVersion->record_version.'"',
            'X-Workflow-If-Match' => '"'.$workflowVersion.'"',
        ])->assertOk();

        $secondVersion->refresh();
        $probe->refresh();

        $this->actingAs($this->approver, 'internal');
        $this->postJson('/api/v1/platform/documents/probes/'.$probeId.'/approve', [], [
            'If-Match' => '"'.$secondVersion->record_version.'"',
            'X-Workflow-If-Match' => '"'.$probe->workflowInstance->record_version.'"',
        ])->assertOk();

        $this->assertSame(2, DocumentVersion::query()->count());
        $this->assertSame(
            DocumentVersionStatus::Superseded,
            DocumentVersion::query()->findOrFail($approvedId)->fresh()->status,
        );
    }

    #[Test]
    public function download_records_access_event(): void
    {
        $probeId = $this->createProbe();
        $upload = $this->uploadPdf($probeId);
        $versionId = $upload->json('data.version.id');

        $this->actingAs($this->uploader, 'internal');

        $this->get('/api/v1/platform/documents/probes/'.$probeId.'/versions/'.$versionId.'/download')
            ->assertOk();

        $this->assertSame(1, DocumentAccessEvent::query()->count());
        $this->assertTrue(
            AuditEvent::query()->where('action', 'document.version.downloaded')->exists(),
        );
    }

    private function createProbe(): string
    {
        $this->actingAs($this->uploader, 'internal');

        $response = $this->postJson('/api/v1/platform/documents/probes', [
            'title' => 'Document probe',
        ]);

        $response->assertCreated();

        return (string) $response->json('data.id');
    }

    private function uploadPdf(string $probeId, ?string $supersedeReason = null): \Illuminate\Testing\TestResponse
    {
        $file = UploadedFile::fake()->createWithContent(
            'sample.pdf',
            "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF",
            'application/pdf',
        );

        $this->actingAs($this->uploader, 'internal');

        $payload = ['file' => $file];

        if ($supersedeReason !== null) {
            $payload['supersede_reason'] = $supersedeReason;
        }

        return $this->postJson('/api/v1/platform/documents/probes/'.$probeId.'/versions', $payload);
    }

    /** @param  list<string>  $permissions */
    private function assignRole(User $user, string $roleCode, array $permissions): void
    {
        $role = Role::query()->updateOrCreate(
            ['code' => $roleCode],
            ['name' => ucfirst(str_replace('_', ' ', $roleCode)), 'is_platform_admin' => false, 'status' => 'active'],
        );

        $role->permissions()->sync(
            Permission::query()->whereIn('code', $permissions)->pluck('id'),
        );

        UserRole::query()->updateOrCreate(
            ['user_id' => $user->id, 'role_id' => $role->id, 'effective_from' => '2026-01-01'],
            ['effective_to' => null],
        );

        UserOfficeScope::query()->updateOrCreate(
            [
                'user_id' => $user->id,
                'scope_type' => OfficeScopeType::AgencyWide->value,
                'effective_from' => '2026-01-01',
            ],
            ['office_id' => null, 'effective_to' => null],
        );
    }
}

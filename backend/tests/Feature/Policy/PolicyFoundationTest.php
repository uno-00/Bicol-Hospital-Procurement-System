<?php

declare(strict_types=1);

namespace Tests\Feature\Policy;

use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Application\Policy\NumberGenerator;
use App\Application\Policy\PolicyResolver;
use App\Application\Policy\WorkingDayCalculator;
use App\Domain\Policy\PolicyVersionStatus;
use App\Models\AuditEvent;
use App\Models\CalendarEntry;
use App\Models\LegalPolicy;
use App\Models\LegalPolicyVersion;
use App\Models\Permission;
use App\Models\ReferenceList;
use App\Models\ReferenceListItem;
use App\Models\Role;
use App\Models\User;
use App\Models\WorkingCalendar;
use Carbon\CarbonImmutable;
use Database\Seeders\IdentityFoundationSeeder;
use Database\Seeders\PolicyFoundationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\Identity\VerifiedStepUpAuthProvider;
use Tests\TestCase;

final class PolicyFoundationTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(IdentityFoundationSeeder::class);
        $this->seed(PolicyFoundationSeeder::class);

        $this->admin = User::query()->where('email', 'admin@bpms.local')->firstOrFail();

        $role = Role::query()->where('code', 'platform_administrator')->firstOrFail();
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->whereIn('code', [
                'policy.policy.view',
                'policy.policy.manage',
                'policy.version.activate',
                'policy.rule.manage',
                'policy.numbering.manage',
                'policy.calendar.manage',
                'policy.reference.manage',
            ])->pluck('id'),
        );
    }

    #[Test]
    public function number_generator_allocates_unique_sequential_numbers(): void
    {
        $generator = app(NumberGenerator::class);

        $first = $generator->next('platform.probe', ['fiscal_year' => '2026']);
        $second = $generator->next('platform.probe', ['fiscal_year' => '2026']);

        $this->assertSame('PROBE-2026-000001', $first);
        $this->assertSame('PROBE-2026-000002', $second);
        $this->assertNotSame($first, $second);
    }

    #[Test]
    public function number_probe_endpoint_allocates_numbers(): void
    {
        $this->actingAs($this->admin, 'internal');

        $response = $this->postJson('/api/v1/platform/numbering/probes', [
            'fiscal_year' => 2026,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.number', 'PROBE-2026-000001');
    }

    #[Test]
    public function policy_activation_supersedes_previous_version_and_preserves_history(): void
    {
        $this->app->instance(StepUpAuthProvider::class, new VerifiedStepUpAuthProvider);
        $this->actingAs($this->admin, 'internal');

        $policy = LegalPolicy::query()->where('code', 'platform.reference')->firstOrFail();
        $version = LegalPolicyVersion::query()
            ->where('legal_policy_id', $policy->id)
            ->where('version_number', 1)
            ->firstOrFail();

        $this->putJson('/api/v1/policies/platform.reference/versions/1/rules', [
            'parameter' => 'sample_threshold',
            'value' => ['amount' => 1000, 'currency' => 'PHP'],
        ])->assertOk();

        $this->postJson(
            '/api/v1/policies/platform.reference/versions/1/activate',
            ['effective_from' => '2026-01-01'],
            ['If-Match' => '"1"'],
        )->assertOk()
            ->assertJsonPath('data.status', PolicyVersionStatus::Active->value);

        $this->postJson('/api/v1/policies/platform.reference/versions', [
            'legal_source' => 'Updated reference pending BRHMC validation',
        ])->assertCreated();

        $this->putJson('/api/v1/policies/platform.reference/versions/2/rules', [
            'parameter' => 'sample_threshold',
            'value' => ['amount' => 2000, 'currency' => 'PHP'],
        ])->assertOk();

        // Plain values (a number, text) are accepted as well, as the Policies screen sends them.
        $this->putJson('/api/v1/policies/platform.reference/versions/2/rules', ['parameter' => 'sample_count', 'value' => 3])->assertOk();
        $this->putJson('/api/v1/policies/platform.reference/versions/2/rules', ['parameter' => 'sample_count_missing'])->assertUnprocessable();

        $this->postJson(
            '/api/v1/policies/platform.reference/versions/2/activate',
            ['effective_from' => '2026-07-01'],
            ['If-Match' => '"1"'],
        )->assertOk();

        $resolver = app(PolicyResolver::class);

        $this->assertSame(
            ['amount' => 1000, 'currency' => 'PHP'],
            $resolver->ruleValue('platform.reference', 'sample_threshold', CarbonImmutable::parse('2026-03-01')),
        );

        $this->assertSame(
            ['amount' => 2000, 'currency' => 'PHP'],
            $resolver->ruleValue('platform.reference', 'sample_threshold', CarbonImmutable::parse('2026-08-01')),
        );

        $this->assertTrue(
            AuditEvent::query()->where('action', 'policy.version.activated')->exists(),
        );
    }

    #[Test]
    public function policy_activation_requires_step_up_when_provider_is_disabled(): void
    {
        $this->actingAs($this->admin, 'internal');

        $this->postJson(
            '/api/v1/policies/platform.reference/versions/1/activate',
            ['effective_from' => '2026-01-01'],
            ['If-Match' => '"1"'],
        )->assertForbidden()
            ->assertJsonPath('error.code', 'STEP_UP_UNAVAILABLE');
    }

    #[Test]
    public function working_day_calculator_skips_weekends_and_holidays(): void
    {
        $calendar = WorkingCalendar::query()->where('code', 'brhmc.default')->firstOrFail();

        CalendarEntry::query()->create([
            'working_calendar_id' => $calendar->id,
            'entry_date' => '2026-09-08',
            'entry_type' => 'holiday',
            'name' => 'Test holiday',
            'effective_from' => '2026-01-01',
        ]);

        $calculator = app(WorkingDayCalculator::class);

        $this->assertFalse($calculator->isWorkingDay('brhmc.default', CarbonImmutable::parse('2026-09-06')));
        $this->assertFalse($calculator->isWorkingDay('brhmc.default', CarbonImmutable::parse('2026-09-08')));

        $result = $calculator->addWorkingDays(
            'brhmc.default',
            CarbonImmutable::parse('2026-09-04'),
            2,
        );

        $this->assertSame('2026-09-09', $result->format('Y-m-d'));
    }

    #[Test]
    public function reference_list_returns_effective_dated_items(): void
    {
        $list = ReferenceList::query()->where('code', 'platform.sample')->firstOrFail();

        ReferenceListItem::query()->create([
            'reference_list_id' => $list->id,
            'code' => 'A',
            'label' => 'Alpha (2025)',
            'effective_from' => '2025-01-01',
            'effective_to' => '2025-12-31',
        ]);

        ReferenceListItem::query()->create([
            'reference_list_id' => $list->id,
            'code' => 'A',
            'label' => 'Alpha (2026)',
            'effective_from' => '2026-01-01',
        ]);

        $this->actingAs($this->admin, 'internal');

        $this->getJson('/api/v1/reference-lists/platform.sample/items?as_of=2025-06-01')
            ->assertOk()
            ->assertJsonPath('data.0.label', 'Alpha (2025)');

        $this->getJson('/api/v1/reference-lists/platform.sample/items?as_of=2026-06-01')
            ->assertOk()
            ->assertJsonPath('data.0.label', 'Alpha (2026)');
    }

    #[Test]
    public function list_items_end_and_holidays_are_withdrawn_without_deleting_them(): void
    {
        $list = ReferenceList::query()->where('code', 'platform.sample')->firstOrFail();
        ReferenceListItem::query()->create(['reference_list_id' => $list->id, 'code' => 'B', 'label' => 'Bravo', 'effective_from' => '2026-01-01']);
        ReferenceListItem::query()->create(['reference_list_id' => $list->id, 'code' => 'L', 'label' => 'From the law', 'effective_from' => '2026-01-01', 'metadata' => ['legal_source' => 'IRR of RA No. 12009, Sec. 10']]);
        $this->actingAs($this->admin, 'internal');

        $this->postJson('/api/v1/reference-lists/platform.sample/items/B/end', ['reason' => 'x'])->assertUnprocessable();
        $this->postJson('/api/v1/reference-lists/platform.sample/items/B/end', ['effective_to' => '2026-03-31', 'reason' => 'No longer used (test).'])->assertOk();
        $this->postJson('/api/v1/reference-lists/platform.sample/items/L/end', ['reason' => 'Not ours to end (test).'])->assertUnprocessable()->assertJsonPath('error.code', 'ITEM_FROM_LAW');
        $this->assertCount(0, collect($this->getJson('/api/v1/reference-lists/platform.sample/items?as_of=2026-04-01')->json('data'))->where('code', 'B'));
        $this->assertCount(1, collect($this->getJson('/api/v1/reference-lists/platform.sample/items?as_of=2026-03-01')->json('data'))->where('code', 'B'));
        $this->assertTrue(AuditEvent::query()->where('action', 'reference.item.ended')->exists());

        $id = $this->postJson('/api/v1/calendars/brhmc.default/entries', ['entry_date' => '2026-12-28', 'entry_type' => 'holiday', 'name' => 'Declared in error (test)', 'effective_from' => '2026-01-01'])->assertCreated()->json('data.id');
        $calculator = app(WorkingDayCalculator::class);
        $this->assertSame('2026-12-29', $calculator->addWorkingDays('brhmc.default', CarbonImmutable::parse('2026-12-24'), 2)->format('Y-m-d'));
        $this->postJson("/api/v1/calendars/brhmc.default/entries/{$id}/withdraw", ['reason' => 'Proclamation corrected (test).'])->assertOk();
        $this->postJson("/api/v1/calendars/brhmc.default/entries/{$id}/withdraw", ['reason' => 'Again (test).'])->assertUnprocessable()->assertJsonPath('error.code', 'ENTRY_ALREADY_WITHDRAWN');
        $this->assertSame('2026-12-28', $calculator->addWorkingDays('brhmc.default', CarbonImmutable::parse('2026-12-24'), 2)->format('Y-m-d'));
        $this->assertTrue(CalendarEntry::query()->whereKey($id)->exists());
        $this->assertTrue(AuditEvent::query()->where('action', 'calendar.entry.withdrawn')->exists());
    }
}

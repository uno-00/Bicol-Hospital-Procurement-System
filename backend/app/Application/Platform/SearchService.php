<?php

declare(strict_types=1);

namespace App\Application\Platform;

use App\Application\Identity\OfficeScopeChecker;
use App\Application\Identity\PermissionResolver;
use App\Models\BudgetCall;
use App\Models\Caf;
use App\Models\Contract;
use App\Models\ProcurementActivity;
use App\Models\ProjectProposal;
use App\Models\PurchaseRequest;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * FR-PLT-007. Searches records by number or title. Each record type is
 * searched only when the user holds its view permission, and every result
 * passes the user's office scope. Results link to the screens' routes.
 */
final class SearchService
{
    private const LIMIT_PER_TYPE = 10;

    public function __construct(
        private readonly PermissionResolver $permissions,
        private readonly OfficeScopeChecker $scope,
    ) {}

    /** @return list<array{type: string, id: string, number: string|null, title: string, path: string}> */
    public function search(User $actor, string $query): array
    {
        $query = trim($query);

        if (mb_strlen($query) < 2) {
            throw new BusinessValidationException('SEARCH_TOO_SHORT', 'Type at least two characters.', ['q' => ['At least two characters.']]);
        }

        $like = '%'.addcslashes($query, '%_\\').'%';
        $results = [];
        $agencyLevel = static fn (Model $row): ?int => null;
        $ownOffice = static fn (Model $row): ?int => $row->office_id === null ? null : (int) $row->office_id;

        foreach ([
            ['budget_call', 'planning.budget_call.view', BudgetCall::query(), 'business_number', 'title', $agencyLevel, '/planning/budget-calls/'],
            ['project_proposal', 'planning.proposal.view', ProjectProposal::query(), 'business_number', 'title', $ownOffice, '/planning/proposals/'],
            ['purchase_request', 'procurement.pr.view', PurchaseRequest::query(), 'business_number', 'title', $ownOffice, '/procurement/purchase-requests/'],
            ['procurement_activity', 'procurement.activity.view', ProcurementActivity::query(), 'business_number', 'title', $ownOffice, '/procurement/activities/'],
            ['caf', 'budget.caf.view', Caf::query()->whereNotNull('business_number'), 'business_number', 'object_of_expenditure', $ownOffice, '/budget/cafs/'],
            ['contract', 'contract.record.view', Contract::query(), 'business_number', 'title', static fn (Model $row): ?int => ($id = ProcurementActivity::query()->whereKey($row->procurement_activity_id)->value('office_id')) === null ? null : (int) $id, '/contracts/'],
            ['supplier', 'supplier.record.view', Supplier::query(), 'business_number', 'legal_name', $agencyLevel, '/suppliers/'],
        ] as [$type, $permission, $builder, $number, $title, $officeOf, $path]) {
            if ($this->permissions->hasPermission($actor, $permission)) {
                array_push($results, ...$this->collect($actor, $type, $builder, $number, $title, $officeOf, $path, $like));
            }
        }

        return $results;
    }

    /** @return list<array{type: string, id: string, number: string|null, title: string, path: string}> */
    private function collect(User $actor, string $type, Builder $builder, string $numberColumn, string $titleColumn, Closure $officeOf, string $path, string $like): array
    {
        $found = [];

        foreach ($builder->where(fn ($q) => $q->where($numberColumn, 'like', $like)->orWhere($titleColumn, 'like', $like))->limit(self::LIMIT_PER_TYPE * 5)->get() as $row) {
            if (! $this->scope->allows($actor, $officeOf($row))) {
                continue;
            }

            $found[] = ['type' => $type, 'id' => (string) $row->getKey(), 'number' => $row->{$numberColumn}, 'title' => (string) $row->{$titleColumn}, 'path' => $path.$row->getKey()];

            if (count($found) >= self::LIMIT_PER_TYPE) {
                break;
            }
        }

        return $found;
    }
}

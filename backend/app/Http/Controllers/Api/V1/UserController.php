<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Api\ApiResponse;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\NotFoundApiException;
use App\Support\Api\Pagination\PageSpec;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $page = PageSpec::fromRequest(
            $request,
            allowedSorts: ['id', 'name', 'email', 'created_at'],
            allowedFilters: ['email'],
            defaultSort: 'id',
        );

        $query = User::query();

        if (isset($page->filters['email'])) {
            $query->where('email', 'like', '%'.$page->filters['email'].'%');
        }

        $query->orderBy($page->sort ?? 'id', $page->sortDescending ? 'desc' : 'asc');

        $paginator = $query->paginate(
            perPage: $page->perPage,
            page: $page->page,
        );

        return ApiResponse::data(
            $paginator->items(),
            $page->paginationMeta($paginator->total(), $paginator->lastPage()),
        );
    }

    public function update(Request $request, int $user): JsonResponse
    {
        $model = User::query()->find($user);

        if ($model === null) {
            throw new NotFoundApiException();
        }

        OptimisticLock::assertMatch(
            (int) $model->record_version,
            $request->headers->get('If-Match'),
        );

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
        ]);

        if ($validated !== []) {
            $model->fill($validated);
            $model->record_version = (int) $model->record_version + 1;
            $model->save();
        }

        return ApiResponse::data([
            'id' => $model->id,
            'name' => $model->name,
            'email' => $model->email,
            'record_version' => $model->record_version,
        ]);
    }
}

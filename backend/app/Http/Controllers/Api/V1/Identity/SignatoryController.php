<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Identity;

use App\Application\Identity\SignatoryService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\SignatoryDesignation;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Administration → Signatories, and the names every printed form reads. */
final class SignatoryController extends Controller
{
    public function __construct(private readonly SignatoryService $signatories) {}

    /** Any signed-in staff member reads the designations: the printed forms need them. */
    public function index(): JsonResponse
    {
        return ApiResponse::data(['positions' => SignatoryService::POSITIONS, 'designations' => $this->signatories->all()]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'position' => ['required', 'string', 'max:48'],
            'user_email' => ['required', 'email', 'exists:users,email'],
            'title' => ['nullable', 'string', 'max:255'],
            'effective_from' => ['required', 'date_format:Y-m-d'],
            'basis' => ['required', 'string', 'max:255'],
        ]);
        $user = User::query()->where('email', $validated['user_email'])->firstOrFail();
        $row = $this->signatories->designate($validated['position'], $user, $validated['title'] ?? null, $validated['effective_from'], $validated['basis'], $this->actor($request), $this->requestId($request));

        return ApiResponse::data(['id' => (string) $row->id], status: 201);
    }

    public function end(Request $request, SignatoryDesignation $designation): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'max:500']]);
        $this->signatories->end($designation, $validated['reason'], $this->actor($request), $this->requestId($request));

        return ApiResponse::data(['id' => (string) $designation->id]);
    }

    private function actor(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    private function requestId(Request $request): ?string
    {
        return $request->attributes->get(AssignRequestId::ATTRIBUTE);
    }
}

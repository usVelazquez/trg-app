<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Account;
use Illuminate\Http\JsonResponse;

class AccountController extends Controller
{
    public function index(Request $request): JsonResponse {
        $account = $request->user()
        ->accounts()
        ->where('is_active', true)
        ->orderBy('name')
        ->get(['id', 'name', 'is_active']);

        return response()->json(['data' => $account]);
    }

    public function store(Request $request): JsonResponse {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:75'],
        ]);

        $account = $request->user()->accounts()->create($data);

        return response()->json(['data' => $account], 201);
    }

    public function update(Request $request, Account $account): JsonResponse {
        abort_if($account->user_id !== $request->user()->id, 403, 'No autorizado');

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:75'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $account->update($data);

        return response()->json(['data' => $account]);
    }

    public function destroy(Request $request, Account $account): JsonResponse {
        abort_if($account->user_id !== $request->user()->id, 403, 'No autorizado');

        $account->delete();

        return response()->json(['message' => 'Cuenta eliminada']);
    }
}

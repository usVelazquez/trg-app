<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Account;
use Illuminate\Http\JsonResponse;

class AccountController extends Controller
{
    private function appendBalance(Account $account): Account {
        $income = (float) ($account->income_sum ?? 0);
        $expense = (float) ($account->expense_sum ?? 0);
        $account->balance = round($income - $expense, 2);
        unset($account->income_sum, $account->expense_sum);

        return $account;
    }
    public function index(Request $request): JsonResponse {
        $account = $request->user()
        ->accounts()
        ->withSum(['transactions as income_sum' => fn ($q) => $q->where('is_expense', false)], 'amount')
        ->withSum(['transactions as expense_sum' => fn ($q) => $q->where('is_expense', true)], 'amount')
        ->orderBy('name')
        ->get()
        ->map(fn (Account $account) => $this->appendBalance($account));

        return response()->json(['data' => $account]);
    }

    public function store(Request $request): JsonResponse {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:75'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $account = $request->user()->accounts()->create([
            'name' => $data['name'],
            'is_active' => $data['is_active'] ?? true,
        ]);

        $account->balance = 0.0;

        return response()->json(['data' => $account], 201);
    }

    public function update(Request $request, Account $account): JsonResponse {
        abort_if($account->user_id !== $request->user()->id, 403, 'No autorizado');

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:75'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $account->update($data);
        $account->loadSum(['transactions as income_sum' => fn ($q) => $q->where('is_expense', false)], 'amount');
        $account->loadSum(['transactions as expense_sum' => fn ($q) => $q->where('is_expense', false)], 'amount');

        return response()->json(['data' => $this->appendBalance($account)]);
    }

    public function destroy(Request $request, Account $account): JsonResponse {
        abort_if($account->user_id !== $request->user()->id, 403, 'No autorizado');

        $account->delete();

        return response()->json(['message' => 'Cuenta eliminada']);
    }
}

<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Http\Requests\StoreTransactionRequest;
use App\Models\Transaction;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\Rule;

class TransactionController extends Controller
{
    public function index(Request $request): JsonResponse {
        $perPage = min(max($request->integer('per_page', 15), 1), 100);

        $transaction = $request->user()
        ->transactions()
        ->with(['account:id,name', 'category:id,name,is_expense'])
        ->latest('occurred_at')
        ->latest('id');

        if($request->filled('type')) {
            if($request->string('type')->toString() === 'expense') {
                $transaction->where('is_expense', true);
            } elseif($request->string('type')->toString() === 'income') {
                $transaction->where('is_expense', false);
            }
        }

        if($request->filled('search')) {
            $term = '%' . trim($request->string('search')->toString()) . '%';
            $transaction->where(function($q) use ($term) {
                $q->where('concept', 'like', $term)
                ->orWhereHas('category', fn($c) => $c->where('name', 'like', $term))
                ->orWhereHas('account', fn($a) => $a->where('name', 'like', $term));
            });
        }
        return response()->json($transaction->paginate($perPage));
    }

    public function store(StoreTransactionRequest $request): JsonResponse {
        $transaction = $request->user()->transactions()->create($request->validated());
        $transaction->load(['account:id,name', 'category:id,name,is_expense']);

        return response()->json([
            'message' => 'Movimiento registrado',
            'data' => $transaction,
        ], 201);
    }

    // Update transactions and manage account categories
    public function update(Request $request, Transaction $transaction): JsonResponse {
        abort_if($transaction->user_id !== $request->user()->id, 403, 'No autorizado');
        abort_if($transaction->is_transfer, 422, 'Las transferencias no se editan; elimínala y créala de nuevo.');

        $validated = $request->validate([
            'account_id' => [
                'sometimes',
                'integer',
                Rule::exists('accounts', 'id')
                    ->where('user_id', $request->user()->id)
                    ->whereNull('deleted_at'),
            ],
            'category_id' => [
                'sometimes',
                'integer',
                Rule::exists('categories', 'id')
                    ->where('user_id', $request->user()->id)
                    ->whereNull('deleted_at'),
            ],
            'is_expense' => ['sometimes', 'boolean'],
            'amount' => ['sometimes', 'numeric', 'min:0.01', 'max:9999999999.99'],
            'concept' => ['sometimes', 'string', 'max:140'],
            'occurred_at' => ['sometimes', 'date'],
        ]);
        $transaction->update($validated);

        return response()->json([
            'message' => 'Movimiento actualizado',
            'data' => $transaction->fresh(['account:id,name', 'category:id,name,is_expense']),
        ]);
    }

    public function destroy(Request $request, Transaction $transaction): JsonResponse {
        abort_if($transaction->user_id !== $request->user()->id, 403, 'No autorizado');

        if($transaction->is_transfer && $transaction->transfer_group_id) {
            $request->user()
                ->transactions()
                ->where('transfer_group_id', $transaction->transfer_group_id)
                ->delete();
        } else {
            $transaction->delete();
        }
        
        return response()->json(['message' => 'Movimiento eliminado']);
    }
}

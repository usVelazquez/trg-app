<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Http\Requests\StoreTransactionRequest;
use App\Models\Transaction;
use Illuminate\Http\JsonResponse;

class TransactionController extends Controller
{
    public function index(Request $request): JsonResponse {
        $transaction = $request->user()
        ->transactions()
        ->with(['account:id,name', 'category:id,name,is_expense'])
        ->orderByDesc('occurred_at')
        ->paginate(20);

        return response()->json($transaction);
    }

    public function store(StoreTransactionRequest $request): JsonResponse {
        $transaction = $request->user()->transactions()->create($request->validated());
        $transaction->load(['account:id,name', 'category:id,name,is_expense']);

        return response()->json([
            'message' => 'Movimiento registrado',
            'date' => $transaction,
        ], 201);
    }

    public function destroy(Request $request, Transaction $transaction): JsonResponse {
        abort_if($transaction->user_id !== $request->user()->id, 403, 'No autorizado');

        $transaction->delete();

        return response()->json(['message' => 'Movimiento eliminado']);
    }
}

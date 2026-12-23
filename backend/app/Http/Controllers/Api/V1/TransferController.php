<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Account;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class TransferController extends Controller
{
    public function store(Request $request): JsonResponse {
        $user = $request->user();

        $validated = $request->validate([
            'from_account_id' => [
                'required',
                'integer',
                Rule::exists('accounts', 'id')->where('user_id', $user->id),
            ],
            'to_account_id' => [
                'required',
                'integer',
                'different:from_account_id',
                Rule::exists('accounts', 'id')->where('user_id', $user->id),
            ],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'concept' => ['nullable', 'string', 'max:255'],
            'occurred_at' => ['nullable', 'date'],
        ], [
            'to_account_id.different' => 'La cuenta destino debe ser destina a la cuenta origen.',
        ]);

        $fromAccount = Account::findOrFail($validated['from_account_id']);
        $toAccount = Account::findOrFail($validated['to_account_id']);

        $groupId = (string) Str::uuid();
        $occurredAt = $validated['ocurred_at'] ?? now();
        $note = trim((string) ($validated['concept'] ?? ''));

        $category = $user->categories()->firstOrCreate([
            'name' => 'Transferencia',
            'is_expense' => false,
        ]);

        DB::transaction(function() use(
            $user,
            $fromAccount,
            $toAccount,
            $category,
            $validated,
            $groupId,
            $occurredAt,
            $note
        ) {
            $outConcept = $note !== ''
            ? "{$note} (a {$toAccount->name})"
            : "Transferencia a {$toAccount->name}";

            $inConcept = $note !== ''
            ? "{$note} (desde {$fromAccount->name})"
            : "Transferencia desde {$fromAccount->name}";

            // Salida de cuenta origen
            $user->transactions()->create([
                'account_id' => $fromAccount->id,
                'category_id' => $category->id,
                'is_expense' => true,
                'is_transfer_group_id' => $groupId,
                'amount' => $validated['amount'],
                'concept' => $outConcept,
                'occurred_at' => $occurredAt,
            ]);

            // Entrada a cuenta destino
            $user->transactions()->create([
                'account_id' => $toAccount->id,
                'category_id' => $category->id,
                'is_expense' => false,
                'is_transfer' => true,
                'transfer_group_id' => $groupId,
                'amount' => $validated['amount'],
                'concept' => $inConcept,
                'occurred_at' => $occurredAt,
            ]);
        });

        return response()->json([
            'message' => 'Transferencia registrada correctamente',
            'transfer_group_id' => $groupId,
        ], 201);
    }
}

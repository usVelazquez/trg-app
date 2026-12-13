<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\SavingGoal;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Laravel\Mcp\Exceptions\JsonRpcException;

class SavingGoalController extends Controller
{
    public function index(Request $request): JsonResponse {
        $goals = $request->user()
            ->savingGoals()
            ->orderByRaw('deadline IS NULL, deadline ASC')
            ->latest('id')
            ->get();

            return response()->json(['data' => $goals]);
    }

    public function store(Request $request): JsonResponse {
        $validate = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'target_amount' => ['required', 'numeric', 'min:1'],
            'saved_amount' => ['sometimes', 'numeric', 'min:0'],
            'deadline' => ['nullable', 'date'],
        ]);

        $goal = $request->user()->savingGoals()->create([
            'name' => $validate['name'],
            'target_amount' => $validate['target_amount'],
            'saved_amount' => $validate['saved_amount'] ?? 0,
            'deadline' => $validate['deadline'] ?? null,
        ]);

        return response()->json([
            'message' => 'Meta creada',
            'data' => $goal,
        ], 201);
    }

    public function update(Request $request, SavingGoal $savingGoal): JsonResponse {
        abort_if($savingGoal->user_id !== $request->user()->id, 403, 'No autorizado');

        $validate = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'target_amount' => ['required', 'numeric', 'min:1'],
            'saved_amount' => ['sometimes', 'numeric', 'min:0'],
            'deadline' => ['nullable', 'date'],
        ]);

        $savingGoal->update($validate);

        return response()->json([
            'message' => 'Meta actualizada',
            'data' => $savingGoal,
        ]);
    }

    public function contribute(Request $request, SavingGoal $savingGoal): JsonResponse {
        abort_if($savingGoal->user_id !== $request->user()->id, 403, 'No autorizado');

        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'account_id' => [
                'nullable',
                'integer',
                Rule::exists('accounts', 'id')->where('user_id', $request->user()->id),
            ],
        ]);

        DB::transaction(function() use ($request, $savingGoal, $validated) {
            $savingGoal->increment('saved_amount', $validated['amount']);

            if(!empty($validated['account_id'])) {
                $category = $request->user()->categories()->firstOrCreate(
                    ['name' => 'Ahorro', 'is_expense' => true]
                );

                $request->user()->transactions()->create([
                    'account_id' => $validated['account_id'],
                    'category_id' => $category->id,
                    'is_expense' => true,
                    'amount' => $validated['amount'],
                    'concept' => "Abono a meta: {$savingGoal->name}",
                    'occurred_at' => now(),
                ]);
            }
        });

        return response()->json([
            'message' => 'Abono registrado',
            'data' => $savingGoal->fresh(),
        ]);
    }

    public function destroy(Request $request, SavingGoal $savingGoal): JsonResponse {
        abort_if($savingGoal->user_id !== $request->user()->id, 403, 'No autorizado');
        $savingGoal->delete();

        return response()->json(['message' => 'Meta eliminada']);
    }
}

<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Budget;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class BudgetController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'month' => ['nullable', 'integer', 'min:1', 'max:12'],
        ]);

        $user = $request->user();
        $year = (int) ($validated['year'] ?? now()->year);
        $month = (int) ($validated['month'] ?? now()->month);

        $start = Carbon::create($year, $month, 1)->startOfMonth();
        $end = $start->copy()->endOfMonth();

        // Gasto real por categoría (solo gastos, excluyendo transferencias)
        $spentByCategory = $user->transactions()
            ->where('is_expense', true)
            ->where('is_transfer', false)
            ->whereBetween('occurred_at', [$start, $end])
            ->groupBy('category_id')
            ->selectRaw('category_id, SUM(amount) as total_spent')
            ->pluck('total_spent', 'category_id');

        $budgets = $user->budgets()
            ->with('category:id,name,is_expense')
            ->where('year', $year)
            ->where('month', $month)
            ->get();

        $totalLimit = 0.0;
        $totalSpent = 0.0;
        $warningCount = 0;
        $exceededCount = 0;

        $items = $budgets->map(function (Budget $budget) use (
            $spentByCategory,
            &$totalLimit,
            &$totalSpent,
            &$warningCount,
            &$exceededCount
        ) {
            $limit = (float) $budget->limit_amount;
            $spent = (float) ($spentByCategory[$budget->category_id] ?? 0);
            $remaining = round($limit - $spent, 2);
            $percentage = $limit > 0 ? round(($spent / $limit) * 100, 1) : 0.0;

            if ($percentage > 100) {
                $status = 'exceeded';
                $exceededCount++;
            } elseif ($percentage >= 80) {
                $status = 'warning';
                $warningCount++;
            } else {
                $status = 'ok';
            }

            $totalLimit += $limit;
            $totalSpent += $spent;

            return [
                'id' => $budget->id,
                'category_id' => $budget->category_id,
                'category_name' => $budget->category?->name ?? 'Categoría eliminada',
                'year' => $budget->year,
                'month' => $budget->month,
                'limit_amount' => $limit,
                'spent_amount' => $spent,
                'remaining_amount' => $remaining,
                'percentage' => $percentage,
                'status' => $status,
            ];
        })->sortByDesc('percentage')->values();

        $totalLimit = round($totalLimit, 2);
        $totalSpent = round($totalSpent, 2);

        return response()->json([
            'period' => [
                'year' => $year,
                'month' => $month,
            ],
            'totals' => [
                'total_limit' => $totalLimit,
                'total_spent' => $totalSpent,
                'total_remaining' => round($totalLimit - $totalSpent, 2),
                'percentage' => $totalLimit > 0 ? round(($totalSpent / $totalLimit) * 100, 1) : 0.0,
                'warning_count' => $warningCount,
                'exceeded_count' => $exceededCount,
            ],
            'data' => $items,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'category_id' => [
                'required',
                'integer',
                Rule::exists('categories', 'id')->where(function ($query) use ($user) {
                    $query->where('user_id', $user->id)
                        ->where('is_expense', true)
                        ->where('name', '!=', 'Transferencia')
                        ->whereNull('deleted_at');
                }),
            ],
            'year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'month' => ['required', 'integer', 'min:1', 'max:12'],
            'limit_amount' => ['required', 'numeric', 'min:0.01'],
        ], [
            'category_id.exists' => 'Selecciona una categoría de gasto válida.',
        ]);

        $budget = $user->budgets()->updateOrCreate(
            [
                'category_id' => $validated['category_id'],
                'year' => $validated['year'],
                'month' => $validated['month'],
            ],
            [
                'limit_amount' => $validated['limit_amount'],
            ]
        );

        return response()->json([
            'message' => 'Presupuesto guardado',
            'data' => $budget->load('category:id,name,is_expense'),
        ], 201);
    }

    public function update(Request $request, Budget $budget): JsonResponse
    {
        abort_if($budget->user_id !== $request->user()->id, 403, 'No autorizado');

        $validated = $request->validate([
            'limit_amount' => ['required', 'numeric', 'min:0.01'],
        ]);

        $budget->update($validated);

        return response()->json([
            'message' => 'Presupuesto actualizado',
            'data' => $budget->fresh('category:id,name,is_expense'),
        ]);
    }

    public function destroy(Request $request, Budget $budget): JsonResponse
    {
        abort_if($budget->user_id !== $request->user()->id, 403, 'No autorizado');
        $budget->delete();

        return response()->json(['message' => 'Presupuesto eliminado']);
    }

    public function copyPrevious(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'month' => ['required', 'integer', 'min:1', 'max:12'],
        ]);

        $user = $request->user();
        $year = (int) $validated['year'];
        $month = (int) $validated['month'];

        $prev = Carbon::create($year, $month, 1)->subMonth();

        $previousBudgets = $user->budgets()
            ->whereHas('category', fn ($q) => $q->where('is_expense', true))
            ->where('year', $prev->year)
            ->where('month', $prev->month)
            ->get();

        if ($previousBudgets->isEmpty()) {
            return response()->json([
                'message' => 'No hay presupuestos registrados en el mes anterior.',
                'copied_count' => 0,
            ]);
        }

        $copied = 0;
        DB::transaction(function () use ($user, $previousBudgets, $year, $month, &$copied) {
            foreach ($previousBudgets as $prevBudget) {
                $created = $user->budgets()->firstOrCreate(
                    [
                        'category_id' => $prevBudget->category_id,
                        'year' => $year,
                        'month' => $month,
                    ],
                    [
                        'limit_amount' => $prevBudget->limit_amount,
                    ]
                );

                if ($created->wasRecentlyCreated) {
                    $copied++;
                }
            }
        });

        return response()->json([
            'message' => $copied > 0
                ? "Se copiaron {$copied} presupuestos del mes anterior."
                : 'Todos los presupuestos del mes anterior ya existen en este mes.',
            'copied_count' => $copied,
        ]);
    }
}

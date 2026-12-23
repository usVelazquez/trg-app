<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class SummaryController extends Controller
{
    /**
     * Handle the incoming request.
     */
    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'month' => ['nullable', 'integer', 'min:1', 'max:12'],
        ]);

        $year = (int) ($validated['year'] ?? now()->year);
        $month = (int) ($validated['month'] ?? now()->month);

        $start = Carbon::create($year, $month, 1)->startOfMonth();
        $end = $start->copy()->endOfMonth();

        // Una sola consulta SQL sin mutar el Query Builder
        $totals = $request->user()
            ->transactions()
            ->where('is_transfer', false)
            ->whereBetween('occurred_at', [$start, $end])
            ->selectRaw('
                COALESCE(SUM(CASE WHEN is_expense = 0 THEN amount ELSE 0 END), 0) as income,
                COALESCE(SUM(CASE WHEN is_expense = 1 THEN amount ELSE 0 END), 0) as expenses
            ')
            ->first();

        $income = (float) ($totals->income ?? 0);
        $expenses = (float) ($totals->expenses ?? 0);
        $balance = round($income - $expenses, 2);

        // 2. Desglose agrupado por categoría
        $byCategory = $request->user()
            ->transactions()
            ->join('categories', 'transactions.category_id', '=', 'categories.id')
            ->where('transactions.is_transfer', false)
            ->whereBetween('transactions.occurred_at', [$start, $end])
            ->groupBy('transactions.category_id', 'categories.name', 'transactions.is_expense')
            ->selectRaw('
                transactions.category_id,
                categories.name as category_name,
                transactions.is_expense,
                COUNT(transactions.id) as transactions_count,
                SUM(transactions.amount) as total
            ')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($row) => [
                'category_id' => (int) $row->category_id,
                'category_name' => $row->category_name,
                'is_expense' => (bool) $row->is_expense,
                'transactions_count' => (int) $row->transactions_count,
                'total' => (float) $row->total,
            ]);

        return response()->json([
            'period' => [
                'year' => $year,
                'month' => $month,
                'from' => $start->toDateTimeString(),
                'to' => $end->toDateTimeString(),
            ],
            'totals' => [
                'income' => $income,
                'expenses' => $expenses,
                'balance' => $balance,
            ],
            'by_category' => $byCategory,
        ]);
    }
}

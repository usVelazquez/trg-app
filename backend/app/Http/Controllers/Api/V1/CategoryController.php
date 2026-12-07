<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Category;
use Illuminate\Http\JsonResponse;

class CategoryController extends Controller
{
    public function index(Request $request): JsonResponse {
        $category = $request->user()
        ->categories()
        ->orderBy('name')
        ->get(['id', 'name', 'is_expense']);

        return response()->json(['data' => $category]);
    }

    public function store(Request $request): JsonResponse {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:140'],
            'is_expense' => ['required', 'boolean'],
        ]);

        $category = $request->user()->categories()->create($data);

        return response()->json(['data' => $category], 201);
    }

    public function update(Request $request, Category $category): JsonResponse {
        abort_if($category->user_id !== $request->user()->id, 403, 'No autorizado');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:140'],
            'is_expense' => ['required', 'boolean'],
        ]);

        $category->update($data);

        return response()->json(['data' => $category]);
    }

    public function destroy(Request $request, Category $category): JsonResponse {
        abort_if($category->user_id !== $request->user()->id, 403, 'No autorizado');

        $category->delete();

        return response()->json(['message' => 'Categoria eliminada']);
    }
}

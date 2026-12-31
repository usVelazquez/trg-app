<?php

use App\Http\Controllers\Api\V1\AccountController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\BudgetController;
use App\Http\Controllers\Api\V1\CategoryController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\SavingGoalController;
use App\Http\Controllers\Api\V1\SummaryController;
use App\Http\Controllers\Api\V1\TransactionController;
use App\Http\Controllers\Api\V1\TransferController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function() {
    // Public Routes
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);

    // Sanctum-protected routes
    Route::middleware('auth:sanctum')->group(function() {
        Route::get('/summary', SummaryController::class);
        Route::get('/me', fn (Request $request) => $request->user());
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::post('/saving-goals/{savingGoal}/contribute', [SavingGoalController::class, 'contribute']);
        Route::patch('/profile', [ProfileController::class, 'update']);
        Route::delete('/profile', [ProfileController::class, 'destroy']);
        Route::post('/transfers', [TransferController::class, 'store']);
        Route::post('/budgets/copy-previous', [BudgetController::class, 'copyPrevious']);

        Route::apiResource('accounts', AccountController::class)->except(['show']);
        Route::apiResource('categories', CategoryController::class)->except(['show']);
        Route::apiResource('transactions', TransactionController::class)->only(['index', 'store', 'update', 'destroy']);
        Route::apiResource('saving-goals', SavingGoalController::class)->except(['show']);
        Route::apiResource('budgets', BudgetController::class)->except(['show']);
    });
});

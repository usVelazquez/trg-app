<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (!Schema::hasTable('budgets')) {
            Schema::create('budgets', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->foreignId('category_id')->constrained()->cascadeOnDelete();
                $table->unsignedSmallInteger('year');
                $table->unsignedTinyInteger('month');
                $table->decimal('limit_amount', 12, 2);
                $table->timestamps();

                $table->unique(['user_id', 'category_id', 'year', 'month'], 'budgets_user_cat_period_unique');
                $table->index(['user_id', 'year', 'month'], 'budgets_user_year_month_index');
            });

            return;
        }

        $hasUnique = Schema::hasIndex('budgets', 'budgets_user_cat_period_unique');
        $hasPeriodIndex = Schema::hasIndex('budgets', 'budgets_user_year_month_index');

        if (!$hasUnique || !$hasPeriodIndex) {
            Schema::table('budgets', function (Blueprint $table) use ($hasUnique, $hasPeriodIndex) {
                if (!$hasUnique) {
                    $table->unique(['user_id', 'category_id', 'year', 'month'], 'budgets_user_cat_period_unique');
                }
                if (!$hasPeriodIndex) {
                    $table->index(['user_id', 'year', 'month'], 'budgets_user_year_month_index');
                }
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('budgets');
    }
};

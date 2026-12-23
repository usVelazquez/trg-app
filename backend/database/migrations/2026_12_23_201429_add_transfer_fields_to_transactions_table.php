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
        Schema::table('transactions', function (Blueprint $table) {
            Schema::table('transactions', function(Blueprint $table) {
                $table->boolean('is_transfer')->default(false)->after('is_expense')->index();
                $table->uuid('transfer_group_id')->nullable()->after('is_transfer')->index();
            });
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropColumn(['is_transfer', 'transfer_group_id']);
        });
    }
};

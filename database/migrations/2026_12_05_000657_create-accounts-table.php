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
        Schema::create('accounts', function(Blueprint $table) {
            $table->id();
            $table->string('name', 75);
            $table->boolean('is_active')->default(true);
            $table->string('payment_method_name', 75);
            $table->timestamps();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete; // Llave foranea
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('accounts');
    }
};

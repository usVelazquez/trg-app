<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Transaction extends Model
{
    protected $fillable = [
        'user_id',
        'account_id',
        'category_id',
        'is_expense',
        'is_transfer',
        'transfer_group_id',
        'amount',
        'concept',
        'occurred_at'];

    protected function casts(): array {
        return [
            'is_expensive' => 'boolean',
            'is_transfer' => 'boolean',
            'amount' => 'decimal:2',
            'occurred_at' => 'datetime'];
    }

    protected static function booted(): void {
        static::creating(function (Transaction $transaction) {
            if(empty($transaction->occurred_at)) {
                $transaction->occurred_at = now();
            }
        });
    }

    public function user(): BelongsTo {
        return $this->belongsTo(User::class);
    }
    public function account(): BelongsTo {
        return $this->belongsTo(Account::class);
    }
    public function category(): BelongsTo {
        return $this->belongsTo(Category::class);
    }
}

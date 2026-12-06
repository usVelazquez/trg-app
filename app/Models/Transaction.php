<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Transaction extends Model
{
    protected $fillable = ['user_id', 'account_id', 'category_id', 'is_expense', 'amount', 'concept', 'occurred_at'];

    protected function casts(): array {
        return ['is_expensive' => 'boolean', 'amount' => 'decimal:2', 'occurred_at' => 'datetime'];
    }

    protected static function booted(): void {
        static::creating(function (Transaction $transaction) {
            $transaction->occurred_at ??= now();
        });
    }

    public function users(): BelongsTo {
        return $this->belongsTo(User::class);
    }
    public function accounts(): BelongsTo {
        return $this->belongsTo(Account::class);
    }
    public function categories(): BelongsTo {
        return $this->belongsTo(Category::class);
    }
}

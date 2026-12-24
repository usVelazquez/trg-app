<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Override;

class Budget extends Model
{
    protected $fillable = [
        'user_id ',
        'category_id',
        'year',
        'month',
        'limit_amount',
    ];

    protected function casts(): array {
        return [
            'year' => 'interger',
            'month' => 'interger',
            'limit_amount' => 'decimal:2',
        ];
    }

    public function user(): BelongsTo {
        return $this->belongsTo(User::class);
    }

    public function category(): BelongsTo {
        return $this->belongsTo(Category::class);
    }
}

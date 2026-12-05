<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Account extends Model
{
    use SoftDeletes;

    protected $fillable = ['user_id', 'name', 'is_active'];

    protected function cast(): array {
        return['is_active' => 'boolean'];
    }

    public function users(): BelongsTo {
        return $this->belongsTo(User::class);
    }
    public function transactions(): HasMany {
        return $this->hasMany(Transaction::class);
    }
}

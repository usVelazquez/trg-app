<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTransactionRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $userId = $this->user()->id;
        return [
            'account_id' => [
                'required',
                'integer',
                Rule::exists('accounts', 'id')
                ->where('user_id', $userId)
                ->whereNull('deleted_at'),
            ],
            'category_id' => [
                'required',
                'integer',
                Rule::exists('categories', 'id')
                ->where('user_id', $userId)
                ->whereNull('deleted_at'),
            ],
            'is_expense' => ['required', 'boolean'],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:9999999999.99'],
            'concept' => ['required', 'string', 'max:140'],
            'occurred_at' => ['nullable', 'date']
        ];
    }
}

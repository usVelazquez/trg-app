<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function index(Request $request): JsonResponse {
        return response()->json([
            'data' => $request->user()->accounts()->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request): JsonResponse {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $account = $request->user()->accounts->create([
            'name' => $validated['name'],
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json(['data' => $account], 201);
    }

    public function update(Request $request, Account $account): JsonResponse {
        abort_if($account->user_id !== $request->user()->id, 403, 'No autorizado');

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $account->update($validated);
        return response()->json(['data' => $account]);
    }

    // Register new user
    public function register(Request $request): JsonResponse {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:75'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'device_name' => ['nullable', 'string', 'max:60'],
        ]);

        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => $data['password'],
        ]);

        // Catalogo inicial editable por el usuario
        $user->accounts()->create(['name'=>'Efectivo']);
        $user->categories()->createMany([
            ['name' => 'Comida', 'is_expense' => true],
            ['name' => 'Transporte', 'is_expense' => true],
            ['name' => 'Servicios', 'is_expense' => true],
            ['name' => 'Otros gastos', 'is_expense' => true],
            ['name' => 'Sueldo', 'is_expense' => false],
        ]);

        $token = $user->createToken($data['device_name'] ?? 'trg-client')->plainTextToken;

        return response()->json([
            'user' => $user,
            'token' => $token,
        ], 201);
    }

    // Existing user login
    public function login(Request $request): JsonResponse {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name'=> ['nullable', 'string', 'max:60'],
        ]);

        $user = User::where('email', $data['email'])->first();

        if(!$user || !Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Las credenciales no son correctas.']
            ]);
        }

        $token = $user->createToken($data['device_name'] ?? 'trg-client')->plainTextToken;

        return response()->json([
            'user' => $user,
            'token' => $token,
        ]);
    }

    // Existing user logout
    public function logout(Request $request): JsonResponse {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['messge' => 'Sesión cerrada']);
    }

    public function destroy(Request $request, Account $account): JsonResponse {
        abort_if($account->user_id !== $request->user()->id, 403, 'No autorizado');
        $account->delete();

        return response()->json(['message' => 'Cuenta eliminada']);
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        // 'string' menolak payload seperti {"username": {"$ne": null}} (NoSQL injection)
        $data = $request->validate([
            'username' => 'required|string|max:100',
            'password' => 'required|string|max:100',
        ]);

        $user = User::where('username', $data['username'])->first();

        if ($user && !$user->is_active) {
            return response()->json(['message' => 'Akun dinonaktifkan.'], 403);
        }

        $token = auth('api')->attempt([
            'username' => $data['username'],
            'password' => $data['password'],
        ]);

        if (!$token) {
            return response()->json(['message' => 'Username atau password salah'], 401);
        }

        $user = auth('api')->user();
        $user->last_login_at = now();
        $user->save();

        return response()->json([
            'message' => 'Login berhasil',
            'token' => $token,
            'token_type' => 'Bearer',
            'expires_in' => auth('api')->factory()->getTTL() * 60,
            'user' => [
                'id' => (string) $user->getKey(),
                'name' => $user->name,
                'role' => $user->role,
            ],
        ]);
    }

    public function register(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'username' => 'required|string|max:100|unique:users,username',
            'email' => 'required|email|max:255|unique:users,email',
            'password' => 'required|string|min:6|max:100',
            'role' => 'required|in:owner,kasir',
        ]);

        $user = User::create($data + ['is_active' => true]);

        return response()->json([
            'message' => 'Akun admin berhasil dibuat',
            'user' => [
                'id' => (string) $user->getKey(),
                'name' => $user->name,
                'username' => $user->username,
                'role' => $user->role,
            ],
        ], 201);
    }

    public function me()
    {
        $user = auth('api')->user();

        return response()->json([
            'id' => (string) $user->getKey(),
            'name' => $user->name,
            'username' => $user->username,
            'email' => $user->email,
            'role' => $user->role,
        ]);
    }

    public function logout()
    {
        auth('api')->logout();

        return response()->json(['message' => 'Logout berhasil']);
    }
}
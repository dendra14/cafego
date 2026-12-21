<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;

// Manajemen akun Admin (FR-005). Seluruh endpoint khusus Owner.
class UserController extends Controller
{
    private function format(User $u): array
    {
        return [
            'id' => (string) $u->getKey(),
            'name' => $u->name,
            'username' => $u->username,
            'email' => $u->email,
            'role' => $u->role,
            'is_active' => (bool) $u->is_active,
            'last_login_at' => optional($u->last_login_at)->toIso8601String(),
            'created_at' => optional($u->created_at)->toIso8601String(),
        ];
    }

    // GET /api/v1/users
    public function index()
    {
        $users = User::orderBy('role')->orderBy('username')->get();

        return response()->json([
            'data' => $users->map(fn ($u) => $this->format($u))->values(),
        ]);
    }

    // PATCH /api/v1/users/{id}/status
    public function updateStatus(Request $request, string $id)
    {
        $data = $request->validate([
            'is_active' => 'required|boolean',
        ]);

        $user = User::find($id);

        if (!$user) {
            return response()->json(['message' => 'Akun tidak ditemukan'], 404);
        }

        if ((string) $user->getKey() === (string) auth('api')->id() && !$data['is_active']) {
            return response()->json(['message' => 'Anda tidak dapat menonaktifkan akun sendiri.'], 422);
        }

        $user->is_active = $data['is_active'];
        $user->save();

        return response()->json([
            'message' => $data['is_active'] ? 'Akun diaktifkan' : 'Akun dinonaktifkan',
            'user' => $this->format($user),
        ]);
    }
}

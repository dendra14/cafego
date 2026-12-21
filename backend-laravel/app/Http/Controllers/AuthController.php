<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use MongoDB\BSON\UTCDateTime;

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

    private const RESET_TTL_MINUTES = 60;

    private function resets()
    {
        return DB::connection('mongodb')->getCollection('password_resets');
    }

    // POST /api/v1/auth/forgot-password
    // Jawaban selalu sama agar tidak membocorkan email mana yang terdaftar.
    public function forgotPassword(Request $request)
    {
        $data = $request->validate([
            'email' => 'required|string|email|max:255',
        ]);

        $user = User::where('email', $data['email'])->where('is_active', true)->first();

        if ($user) {
            $token = Str::random(64);

            $this->resets()->deleteMany(['email' => $user->email]);
            $this->resets()->insertOne([
                'email' => $user->email,
                'token_hash' => hash('sha256', $token),
                'expires_at' => new UTCDateTime(now()->addMinutes(self::RESET_TTL_MINUTES)),
                'createdAt' => new UTCDateTime(now()),
            ]);

            $link = rtrim(config('app.frontend_url'), '/')
                . '/admin/reset-password?token=' . $token . '&email=' . urlencode($user->email);

            Mail::raw(
                "Halo {$user->name},\n\n"
                . "Kami menerima permintaan reset password akun CafeGo Anda.\n"
                . "Buka tautan berikut untuk membuat password baru (berlaku " . self::RESET_TTL_MINUTES . " menit):\n\n"
                . "$link\n\n"
                . "Abaikan email ini jika Anda tidak meminta reset password.",
                fn ($m) => $m->to($user->email)->subject('Reset Password CafeGo')
            );
        }

        return response()->json([
            'message' => 'Jika email terdaftar, tautan reset password telah dikirim.',
        ]);
    }

    // POST /api/v1/auth/reset-password
    public function resetPassword(Request $request)
    {
        $data = $request->validate([
            'email' => 'required|string|email|max:255',
            'token' => 'required|string|size:64',
            'password' => 'required|string|min:6|max:100|confirmed',
        ]);

        $record = $this->resets()->findOne([
            'email' => $data['email'],
            'token_hash' => hash('sha256', $data['token']),
        ]);

        if (!$record || $record['expires_at']->toDateTime() < now()) {
            return response()->json(['message' => 'Token reset tidak valid atau sudah kedaluwarsa.'], 400);
        }

        $user = User::where('email', $data['email'])->first();

        if (!$user) {
            return response()->json(['message' => 'Token reset tidak valid atau sudah kedaluwarsa.'], 400);
        }

        $user->password = $data['password'];
        $user->save();

        $this->resets()->deleteMany(['email' => $data['email']]);

        return response()->json(['message' => 'Password berhasil diubah. Silakan login.']);
    }
}
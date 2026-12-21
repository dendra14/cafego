<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class RoleMiddleware
{
    public function handle(Request $request, Closure $next, string ...$roles)
    {
        $user = auth('api')->user();

        // Akun yang dinonaktifkan Owner langsung kehilangan akses walau token lamanya belum kedaluwarsa
        if ($user && !$user->is_active) {
            return response()->json(['message' => 'Akun dinonaktifkan.'], 403);
        }

        if (!$user || !in_array($user->role, $roles, true)) {
            return response()->json(['message' => 'Anda tidak memiliki akses.'], 403);
        }

        return $next($request);
    }
}
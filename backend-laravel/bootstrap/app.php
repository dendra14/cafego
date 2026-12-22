<?php

use App\Http\Middleware\RoleMiddleware;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
   ->withMiddleware(function (Middleware $middleware) {
    $middleware->alias([
        'role' => RoleMiddleware::class,
    ]);

    // Jangan redirect ke route 'login' (tidak ada di API)
    $middleware->redirectGuestsTo(fn ($request) => null);

    // Di VPS backend berada di belakang reverse proxy (Caddy) dan port-nya tidak dibuka ke publik.
    // Percayai header X-Forwarded-* supaya IP asli pengguna terbaca (dipakai rate limit login/order)
    // dan request HTTPS dikenali dengan benar.
    $middleware->trustProxies(at: '*');
})
->withExceptions(function (Exceptions $exceptions) {
    $exceptions->shouldRenderJsonWhen(function ($request, $e) {
        return $request->is('api/*') || $request->expectsJson();
    });

    $exceptions->render(function (AuthenticationException $e, Request $request) {
        if ($request->is('api/*')) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }
    });
})->create();
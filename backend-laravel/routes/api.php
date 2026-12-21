<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\MenuController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {

    // ===== PUBLIK =====
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
    Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
    Route::post('/auth/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:10,1');

    Route::get('/menus', [MenuController::class, 'index']);
    Route::get('/menus/{id}', [MenuController::class, 'show']);

    Route::post('/orders', [OrderController::class, 'store'])->middleware('throttle:20,1');
    Route::get('/orders/{orderCode}', [OrderController::class, 'show'])
        ->where('orderCode', 'CG-[0-9]{8}-[0-9]{4}');
    Route::post('/orders/{orderCode}/cancel', [OrderController::class, 'cancel'])
        ->where('orderCode', 'CG-[0-9]{8}-[0-9]{4}');

    Route::post('/payments/notification', [PaymentController::class, 'notification']);

    // ===== WAJIB LOGIN =====
    Route::middleware('auth:api')->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);

        // Owner + Kasir
        Route::middleware('role:owner,kasir')->group(function () {
            Route::patch('/menus/{id}/stock', [MenuController::class, 'updateStock']);
            Route::get('/orders', [OrderController::class, 'index']);
            Route::patch('/orders/{id}/status', [OrderController::class, 'updateStatus']);
        });

        // Owner saja
        Route::middleware('role:owner')->group(function () {
            Route::post('/auth/register', [AuthController::class, 'register']);
            Route::get('/users', [UserController::class, 'index']);
            Route::patch('/users/{id}/status', [UserController::class, 'updateStatus']);

            Route::post('/menus', [MenuController::class, 'store']);
            Route::put('/menus/{id}', [MenuController::class, 'update']);
            Route::delete('/menus/{id}', [MenuController::class, 'destroy']);

            Route::get('/dashboard/summary', [DashboardController::class, 'summary']);
            Route::get('/dashboard/revenue', [DashboardController::class, 'revenue']);
            Route::get('/dashboard/topmenus', [DashboardController::class, 'topMenus']);
            Route::get('/dashboard/report', [DashboardController::class, 'report']);
        });
    });
});

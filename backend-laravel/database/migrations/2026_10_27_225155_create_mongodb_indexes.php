<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;
use MongoDB\Laravel\Schema\Blueprint;

return new class extends Migration
{
    protected $connection = 'mongodb';

    public function up(): void
    {
        Schema::create('users', function (Blueprint $c) {
            $c->unique('username');
            $c->unique('email');
        });

        Schema::create('menus', function (Blueprint $c) {
            $c->index(['category' => 1, 'is_active' => 1]);
            $c->index(['name' => 'text']);
        });

        Schema::create('orders', function (Blueprint $c) {
            $c->unique('order_code');
            $c->index(['status' => 1, 'created_at' => -1]);
            $c->index('created_at');
        });

        Schema::create('payments', function (Blueprint $c) {
            $c->unique('gateway_order_id');
            $c->index('order_id');
        });

        Schema::create('password_resets', function (Blueprint $c) {
            $c->expire('expires_at', 0);
        });
    }

    public function down(): void
    {
        foreach (['users', 'menus', 'orders', 'payments', 'password_resets'] as $name) {
            Schema::drop($name);
        }
    }
};
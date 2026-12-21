<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\User;
use Tests\TestCase;

class AdminAndDashboardTest extends TestCase
{
    public function test_owner_registrasi_akun_admin_username_unik(): void
    {
        $owner = $this->tokenFor($this->makeUser('owner'));
        $data = ['name' => 'Kasir Baru', 'username' => 'kasir02', 'email' => 'kasir02@cafego.test', 'password' => 'rahasia123', 'role' => 'kasir'];

        $this->api('POST', '/auth/register', $data, $owner)->assertCreated()->assertJsonPath('user.role', 'kasir');
        $this->api('POST', '/auth/register', $data, $owner)->assertStatus(422)->assertJsonValidationErrors(['username', 'email']);
        $this->api('POST', '/auth/register', ['role' => 'superadmin'] + $data, $owner)->assertStatus(422);

        // Password disimpan sebagai hash Bcrypt
        $this->assertStringStartsWith('$2y$', User::where('username', 'kasir02')->first()->getAuthPassword());
    }

    public function test_owner_melihat_daftar_akun_tanpa_password(): void
    {
        $owner = $this->makeUser('owner');
        $this->makeUser('kasir');

        $this->api('GET', '/users', [], $this->tokenFor($owner))
            ->assertOk()->assertJsonCount(2, 'data')->assertJsonMissingPath('data.0.password');
    }

    public function test_nonaktifkan_akun_mencabut_akses_dan_tidak_bisa_nonaktifkan_diri_sendiri(): void
    {
        $owner = $this->makeUser('owner');
        $kasir = $this->makeUser('kasir');
        $ownerToken = $this->tokenFor($owner);
        $kasirToken = $this->tokenFor($kasir);

        $this->api('GET', '/orders', [], $kasirToken)->assertOk();

        $this->api('PATCH', "/users/{$kasir->id}/status", ['is_active' => false], $ownerToken)->assertOk();
        $this->api('GET', '/orders', [], $kasirToken)->assertForbidden();

        $this->api('PATCH', "/users/{$owner->id}/status", ['is_active' => false], $ownerToken)->assertStatus(422);
        $this->api('PATCH', '/users/aaaaaaaaaaaaaaaaaaaaaaaa/status', ['is_active' => true], $ownerToken)->assertNotFound();

        $this->api('PATCH', "/users/{$kasir->id}/status", ['is_active' => true], $ownerToken)->assertOk();
        $this->api('GET', '/orders', [], $kasirToken)->assertOk();
    }

    public function test_dashboard_hanya_menghitung_pesanan_terbayar(): void
    {
        $menu = $this->makeMenu(['price' => 20000, 'cost' => 8000, 'stock' => 20]);
        $owner = $this->tokenFor($this->makeUser('owner'));

        foreach (['selesai', 'dibayar', 'menunggu_pembayaran', 'dibatalkan'] as $status) {
            $code = $this->api('POST', '/orders', [
                'customer_name' => 'X',
                'table_number' => '1',
                'items' => [['menu_id' => (string) $menu->id, 'quantity' => 1]],
            ])->json('order_code');
            Order::where('order_code', $code)->update(['status' => $status, 'paid_at' => now()]);
        }

        $this->api('GET', '/dashboard/summary', [], $owner)
            ->assertOk()
            ->assertJsonPath('today_revenue', 40000)
            ->assertJsonPath('today_cogs', 16000)
            ->assertJsonPath('today_gross_profit', 24000)
            ->assertJsonPath('today_paid_orders', 2)
            ->assertJsonPath('orders_by_status.dibatalkan', 1);

        $this->api('GET', '/dashboard/topmenus', [], $owner)->assertJsonPath('data.0.quantity', 2);

        $today = now()->format('Y-m-d');
        $revenue = collect($this->api('GET', '/dashboard/revenue', [], $owner)->json('data'))->firstWhere('date', $today);
        $this->assertSame(40000, $revenue['revenue']);

        $this->api('GET', '/dashboard/report?group_by=month', [], $owner)
            ->assertOk()->assertJsonPath('totals.revenue', 40000)->assertJsonPath('totals.gross_profit', 24000);
    }
}

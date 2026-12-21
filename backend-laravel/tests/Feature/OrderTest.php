<?php

namespace Tests\Feature;

use App\Models\Order;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class OrderTest extends TestCase
{
    private function order(array $items, array $extra = [])
    {
        return $this->api('POST', '/orders', $extra + [
            'customer_name' => 'Agung',
            'table_number' => '12',
            'items' => $items,
        ]);
    }

    public function test_tc10_pesanan_valid_201_total_dari_server_stok_berkurang(): void
    {
        $latte = $this->makeMenu(['price' => 25000, 'stock' => 10]);
        $croissant = $this->makeMenu(['price' => 22000, 'stock' => 5, 'category' => 'Pastries']);

        $res = $this->order([
            ['menu_id' => (string) $latte->id, 'quantity' => 2, 'price' => 1], // harga dari client diabaikan
            ['menu_id' => (string) $croissant->id, 'quantity' => 1],
        ], ['notes' => 'Kopi tanpa gula'])->assertCreated();

        $res->assertJsonPath('status', 'menunggu_pembayaran')
            ->assertJsonPath('total_amount', 72000)
            ->assertJsonPath('payment.type', 'qris')
            ->assertJsonPath('payment.qr_url', 'https://example.test/qr.png');

        $this->assertMatchesRegularExpression('/^CG-\d{8}-0001$/', $res->json('order_code'));
        $this->assertSame(8, $latte->fresh()->stock);
        $this->assertSame(4, $croissant->fresh()->stock);

        $order = Order::where('order_code', $res->json('order_code'))->first();
        $this->assertSame('Kopi tanpa gula', $order->notes);
        $this->assertSame(25000, $order->items[0]['price']); // snapshot harga
        Http::assertSentCount(1);
    }

    public function test_tc11_jumlah_melebihi_stok_409_dan_stok_tidak_berubah(): void
    {
        $a = $this->makeMenu(['stock' => 5]);
        $b = $this->makeMenu(['stock' => 1]);

        $this->order([
            ['menu_id' => (string) $a->id, 'quantity' => 2],
            ['menu_id' => (string) $b->id, 'quantity' => 3],
        ])->assertStatus(409);

        $this->assertSame(5, $a->fresh()->stock); // kompensasi: stok item pertama dikembalikan
        $this->assertSame(1, $b->fresh()->stock);
        $this->assertSame(0, Order::count());
    }

    public function test_menu_terarsip_atau_tidak_ada_ditolak(): void
    {
        $arsip = $this->makeMenu(['is_active' => false]);

        $this->order([['menu_id' => (string) $arsip->id, 'quantity' => 1]])->assertStatus(422);
        $this->order([['menu_id' => 'bukan-id', 'quantity' => 1]])->assertStatus(422);
        $this->order([])->assertStatus(422);
    }

    public function test_input_html_disanitasi(): void
    {
        $menu = $this->makeMenu();

        $code = $this->order([['menu_id' => (string) $menu->id, 'quantity' => 1]], [
            'customer_name' => '<script>alert(1)</script>Budi',
        ])->json('order_code');

        $this->api('GET', "/orders/$code")->assertJsonPath('customer_name', 'alert(1)Budi');
    }

    public function test_gagal_membuat_qris_pesanan_dibatalkan_dan_stok_kembali(): void
    {
        Http::swap(new \Illuminate\Http\Client\Factory()); // ganti fake default dari TestCase
        Http::fake(['*/v2/charge' => Http::response(['status_code' => '500', 'status_message' => 'error'], 500)]);
        $menu = $this->makeMenu(['stock' => 4]);

        $this->order([['menu_id' => (string) $menu->id, 'quantity' => 2]])->assertStatus(502);

        $this->assertSame(4, $menu->fresh()->stock);
        $this->assertSame('dibatalkan', Order::first()->status);
    }

    public function test_customer_membatalkan_pesanan_belum_dibayar(): void
    {
        $menu = $this->makeMenu(['stock' => 4]);
        $code = $this->order([['menu_id' => (string) $menu->id, 'quantity' => 3]])->json('order_code');

        $this->api('POST', "/orders/$code/cancel")->assertOk();
        $this->assertSame(4, $menu->fresh()->stock);
        $this->api('POST', "/orders/$code/cancel")->assertStatus(409);
    }

    public function test_tc15_status_melompat_dibayar_ke_selesai_422(): void
    {
        $menu = $this->makeMenu();
        $code = $this->order([['menu_id' => (string) $menu->id, 'quantity' => 1]])->json('order_code');
        Order::where('order_code', $code)->update(['status' => 'dibayar', 'paid_at' => now()]);
        $order = Order::where('order_code', $code)->first();
        $kasir = $this->tokenFor($this->makeUser('kasir'));

        $this->api('PATCH', "/orders/{$order->id}/status", ['status' => 'selesai'], $kasir)->assertStatus(422);
        $this->assertSame('dibayar', $order->fresh()->status);

        $this->api('PATCH', "/orders/{$order->id}/status", ['status' => 'diproses'], $kasir)->assertOk();
        $this->api('PATCH', "/orders/{$order->id}/status", ['status' => 'selesai'], $kasir)->assertOk();
        $this->assertSame('selesai', $order->fresh()->status);
        $this->assertNotNull($order->fresh()->completed_at);
    }

    public function test_tc16_pesanan_lewat_batas_waktu_kedaluwarsa_dan_stok_kembali(): void
    {
        $menu = $this->makeMenu(['stock' => 5]);
        $code = $this->order([['menu_id' => (string) $menu->id, 'quantity' => 2]])->json('order_code');
        $this->assertSame(3, $menu->fresh()->stock);

        Order::where('order_code', $code)->update(['expires_at' => now()->subMinute()]);
        $this->artisan('orders:expire')->assertSuccessful();

        $this->api('GET', "/orders/$code")->assertJsonPath('status', 'kedaluwarsa');
        $this->assertSame(5, $menu->fresh()->stock);
    }

    public function test_pesanan_kedaluwarsa_dilepas_otomatis_saat_ada_pesanan_baru(): void
    {
        $menu = $this->makeMenu(['stock' => 2]);
        $old = $this->order([['menu_id' => (string) $menu->id, 'quantity' => 2]])->json('order_code');
        Order::where('order_code', $old)->update(['expires_at' => now()->subMinute()]);

        // Tanpa scheduler pun stok yang tertahan dilepas sebelum pesanan baru diproses
        $this->order([['menu_id' => (string) $menu->id, 'quantity' => 2]])->assertCreated();
        $this->assertSame('kedaluwarsa', Order::where('order_code', $old)->first()->status);
    }

    public function test_kasir_hanya_melihat_antrean_terbayar_terlama_dulu(): void
    {
        $menu = $this->makeMenu(['stock' => 10]);
        $codes = [];
        foreach (['dibayar', 'diproses', 'menunggu_pembayaran', 'selesai'] as $i => $status) {
            $codes[$status] = $this->order([['menu_id' => (string) $menu->id, 'quantity' => 1]])->json('order_code');
            Order::where('order_code', $codes[$status])->update(['status' => $status]);
        }

        $res = $this->api('GET', '/orders', [], $this->tokenFor($this->makeUser('kasir')))->assertOk();

        $this->assertSame([$codes['dibayar'], $codes['diproses']], collect($res->json('data'))->pluck('order_code')->all());
    }

    public function test_riwayat_owner_filter_status_pencarian_dan_pagination(): void
    {
        $menu = $this->makeMenu(['stock' => 20]);
        foreach (['Budi', 'Sari', 'Budiman'] as $name) {
            $this->order([['menu_id' => (string) $menu->id, 'quantity' => 1]], ['customer_name' => $name]);
        }
        $owner = $this->tokenFor($this->makeUser('owner'));

        $this->api('GET', '/orders?search=budi', [], $owner)->assertJsonPath('meta.total', 2);
        $this->api('GET', '/orders?status=menunggu_pembayaran&limit=1&page=2', [], $owner)
            ->assertJsonPath('meta.total', 3)->assertJsonPath('meta.page', 2)->assertJsonCount(1, 'data');
        $this->api('GET', '/orders?date_from=2000-01-01&date_to=2000-01-02', [], $owner)->assertJsonPath('meta.total', 0);
        $this->api('GET', '/orders?status=ngawur', [], $owner)->assertStatus(422);
    }

    public function test_kode_pesanan_tidak_ada_404(): void
    {
        $this->api('GET', '/orders/CG-20990101-9999')->assertNotFound();
    }
}

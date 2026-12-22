<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\Payment;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PaymentWebhookTest extends TestCase
{
    private string $code;
    private $menu;

    protected function setUp(): void
    {
        parent::setUp();

        $this->menu = $this->makeMenu(['price' => 25000, 'stock' => 10]);
        $this->code = $this->api('POST', '/orders', [
            'customer_name' => 'Agung',
            'table_number' => '3',
            'items' => [['menu_id' => (string) $this->menu->id, 'quantity' => 2]],
        ])->assertCreated()->json('order_code');
    }

    private function orderStatus(): string
    {
        return Order::where('order_code', $this->code)->value('status');
    }

    public function test_tc12_settlement_signature_valid_status_dibayar(): void
    {
        $this->api('POST', '/payments/notification', $this->webhook($this->code, 'settlement', 50000))->assertOk();

        $this->assertSame('dibayar', $this->orderStatus());
        $this->assertNotNull(Order::where('order_code', $this->code)->first()->paid_at);
        $this->assertSame('settlement', Payment::where('gateway_order_id', $this->code)->value('transaction_status'));
    }

    public function test_tc13_signature_tidak_valid_403_data_tidak_berubah(): void
    {
        $this->api('POST', '/payments/notification', $this->webhook($this->code, 'settlement', 50000, false))
            ->assertForbidden();

        $this->api('POST', '/payments/notification', ['order_id' => $this->code])->assertForbidden();
        $this->assertSame('menunggu_pembayaran', $this->orderStatus());
    }

    private function fakeMidtransStatus(string $status, string $statusCode, string $gross = '50000.00'): void
    {
        $this->midtransStatus[$this->code] = [
            'status_code' => $statusCode,
            'order_id' => $this->code,
            'gross_amount' => $gross,
            'transaction_status' => $status,
            'payment_type' => 'qris',
        ];
    }

    public function test_signature_tidak_cocok_diverifikasi_ulang_ke_midtrans_settlement(): void
    {
        $this->fakeMidtransStatus('settlement', '200');

        $this->api('POST', '/payments/notification', $this->webhook($this->code, 'settlement', 50000, false))
            ->assertOk();

        $this->assertSame('dibayar', $this->orderStatus());
        Http::assertSent(fn ($r) => str_ends_with($r->url(), "/v2/{$this->code}/status"));
    }

    public function test_signature_tidak_cocok_payload_palsu_tidak_dipercaya(): void
    {
        // Request palsu mengaku settlement, tetapi Midtrans menyatakan masih pending
        $this->fakeMidtransStatus('pending', '201');

        $this->api('POST', '/payments/notification', $this->webhook($this->code, 'settlement', 50000, false))
            ->assertOk();

        $this->assertSame('menunggu_pembayaran', $this->orderStatus());
        $this->assertSame('pending', Payment::where('gateway_order_id', $this->code)->value('transaction_status'));
    }

    public function test_signature_tidak_cocok_order_tidak_dikenal_tidak_memanggil_midtrans(): void
    {
        $this->api('POST', '/payments/notification', $this->webhook('CG-20990101-0001', 'settlement', 50000, false))
            ->assertForbidden();

        Http::assertNotSent(fn ($r) => str_contains($r->url(), '/status'));
    }

    public function test_signature_secret_key_terpisah_dipakai_untuk_verifikasi(): void
    {
        config(['services.midtrans.signature_key' => 'Mid-server-SIGNATURE-TEST']);

        // Ditandatangani dengan Server Key (bukan Signature Secret Key) → tidak lolos signature,
        // dan Midtrans tidak mengenal transaksi → 403
        $gross = '50000.00';
        $payload = $this->webhook($this->code, 'settlement', 50000);
        $payload['signature_key'] = hash('sha512', $this->code . '200' . $gross . config('services.midtrans.server_key'));
        $this->api('POST', '/payments/notification', $payload)->assertForbidden();
        $this->assertSame('menunggu_pembayaran', $this->orderStatus());

        // Ditandatangani dengan Signature Secret Key → diterima
        $this->api('POST', '/payments/notification', $this->webhook($this->code, 'settlement', 50000))->assertOk();
        $this->assertSame('dibayar', $this->orderStatus());
    }

    public function test_tc14_settlement_dikirim_dua_kali_idempotent(): void
    {
        $payload = $this->webhook($this->code, 'settlement', 50000);

        $this->api('POST', '/payments/notification', $payload)->assertOk();
        $paidAt = Order::where('order_code', $this->code)->first()->paid_at;

        $this->api('POST', '/payments/notification', $payload)->assertOk();

        $this->assertSame('dibayar', $this->orderStatus());
        $this->assertEquals($paidAt, Order::where('order_code', $this->code)->first()->paid_at);
    }

    public function test_notifikasi_expire_setelah_settlement_diabaikan(): void
    {
        $this->api('POST', '/payments/notification', $this->webhook($this->code, 'settlement', 50000))->assertOk();
        $this->api('POST', '/payments/notification', $this->webhook($this->code, 'expire', 50000))->assertOk();

        $this->assertSame('dibayar', $this->orderStatus());
        $this->assertSame('settlement', Payment::where('gateway_order_id', $this->code)->value('transaction_status'));
        $this->assertSame(8, $this->menu->fresh()->stock);
    }

    public function test_webhook_expire_mengedaluwarsakan_dan_mengembalikan_stok(): void
    {
        $this->api('POST', '/payments/notification', $this->webhook($this->code, 'expire', 50000))->assertOk();

        $this->assertSame('kedaluwarsa', $this->orderStatus());
        $this->assertSame(10, $this->menu->fresh()->stock);
    }

    public function test_nominal_tidak_sesuai_422(): void
    {
        $this->api('POST', '/payments/notification', $this->webhook($this->code, 'settlement', 1000))->assertStatus(422);
        $this->assertSame('menunggu_pembayaran', $this->orderStatus());
    }

    public function test_order_id_tidak_dikenal_404(): void
    {
        $this->api('POST', '/payments/notification', $this->webhook('CG-20990101-0001', 'settlement', 50000))
            ->assertNotFound();
    }
}

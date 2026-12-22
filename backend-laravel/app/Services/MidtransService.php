<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

class MidtransService
{
    private function baseUrl(): string
    {
        return config('services.midtrans.is_production')
            ? 'https://api.midtrans.com'
            : 'https://api.sandbox.midtrans.com';
    }

    // Minta QRIS dinamis. Mengembalikan array respons Midtrans.
   public function chargeQris(string $orderCode, int $amount, int $expiryMinutes = 15): array
{
    $request = Http::withBasicAuth(config('services.midtrans.server_key'), '')
        ->acceptJson();

    // Opsional: alamat webhook per transaksi (misalnya URL tunnel saat uji E2E).
    // Kosong = memakai Notification URL dari dashboard Midtrans.
    $notificationUrl = config('services.midtrans.notification_url');
    if (!empty($notificationUrl)) {
        $request = $request->withHeaders(['X-Override-Notification' => $notificationUrl]);
    }

    $response = $request
        ->timeout(15)
        ->post($this->baseUrl() . '/v2/charge', [
            'payment_type' => 'qris',
            'transaction_details' => [
                'order_id' => $orderCode,
                'gross_amount' => $amount,
            ],
            'qris' => ['acquirer' => 'gopay'],
            'custom_expiry' => [
                'expiry_duration' => $expiryMinutes,
                'unit' => 'minute',
            ],
        ]);

    $data = $response->json() ?? [];

    if (!in_array($data['status_code'] ?? null, ['200', '201'], true)) {
        // Log respons asli Midtrans hanya saat gagal, supaya bisa didiagnosis
        \Log::error('Midtrans charge gagal: ' . json_encode($data));
        throw new \RuntimeException('Midtrans: ' . ($data['status_message'] ?? 'gagal membuat QRIS'));
    }

    return $data;
}

    // Ambil status transaksi langsung dari Midtrans (Get Status API, terautentikasi Server Key).
    // Mengembalikan null bila transaksi tidak ditemukan atau Midtrans tidak bisa dihubungi.
    public function getStatus(string $orderCode): ?array
    {
        try {
            $response = Http::withBasicAuth(config('services.midtrans.server_key'), '')
                ->acceptJson()
                ->timeout(10)
                ->get($this->baseUrl() . '/v2/' . rawurlencode($orderCode) . '/status');
        } catch (\Throwable $e) {
            \Log::warning('Midtrans get status gagal: ' . $e->getMessage());
            return null;
        }

        $data = $response->json() ?? [];

        // 200 = settlement/capture, 201 = pending, 202 = deny, 407 = expire
        if (!in_array($data['status_code'] ?? null, ['200', '201', '202', '407'], true)
            || ($data['order_id'] ?? null) !== $orderCode) {
            return null;
        }

        return $data;
    }

    // Verifikasi signature webhook: SHA512(order_id + status_code + gross_amount + kunci).
    // Akun Midtrans dengan banyak Server Key menandatangani notifikasi memakai
    // "Signature Secret Key" yang terpisah; akun lama memakai Server Key itu sendiri.
    public function isValidSignature(array $payload): bool
    {
        $serverKey = (string) (config('services.midtrans.signature_key') ?: config('services.midtrans.server_key'));

        foreach (['order_id', 'status_code', 'gross_amount', 'signature_key'] as $field) {
            if (!isset($payload[$field]) || !is_string($payload[$field])) {
                return false;
            }
        }

        if ($serverKey === '') {
            return false;
        }

        $expected = hash('sha512', $payload['order_id'] . $payload['status_code'] . $payload['gross_amount'] . $serverKey);

        return hash_equals($expected, $payload['signature_key']);
    }
}
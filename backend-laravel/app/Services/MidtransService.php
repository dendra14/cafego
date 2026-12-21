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
    $response = Http::withBasicAuth(config('services.midtrans.server_key'), '')
        ->acceptJson()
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

    // Verifikasi signature webhook: SHA512(order_id + status_code + gross_amount + ServerKey)
    public function isValidSignature(array $payload): bool
    {
        $serverKey = (string) config('services.midtrans.server_key');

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
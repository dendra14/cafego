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

    // Log respons asli Midtrans supaya bisa didiagnosis
    \Log::error('Midtrans response: ' . json_encode($data));

    if (!in_array($data['status_code'] ?? null, ['200', '201'], true)) {
        throw new \RuntimeException('Midtrans: ' . ($data['status_message'] ?? 'gagal membuat QRIS'));
    }

    return $data;
}
}
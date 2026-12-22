<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Payment;
use App\Services\MidtransService;
use App\Services\OrderService;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    public function __construct(private MidtransService $midtrans, private OrderService $orders) {}

    // POST /api/v1/payments/notification (webhook Midtrans)
    public function notification(Request $request)
    {
        $payload = $request->all();

        $orderId = is_string($payload['order_id'] ?? null) ? $payload['order_id'] : '';

        if (!$this->midtrans->isValidSignature($payload)) {
            // Signature tidak cocok (misalnya Server Key berbeda dengan kunci penanda tangan
            // Midtrans). Isi request TIDAK dipercaya: status diambil ulang langsung dari
            // Midtrans lewat Get Status API, dan hanya jawaban Midtrans itu yang dipakai.
            $verified = ($orderId !== '' && Payment::where('gateway_order_id', $orderId)->exists())
                ? $this->midtrans->getStatus($orderId)
                : null;

            if (!$verified) {
                return response()->json(['message' => 'Signature tidak valid'], 403);
            }

            $payload = $verified;
        }

        $payment = Payment::where('gateway_order_id', $orderId)->first();

        if (!$payment) {
            return response()->json(['message' => 'Pembayaran tidak ditemukan'], 404);
        }

        $order = Order::find($payment->order_id);

        if (!$order) {
            return response()->json(['message' => 'Pesanan tidak ditemukan'], 404);
        }

        // Nominal harus sama dengan tagihan
        if ((int) round((float) ($payload['gross_amount'] ?? 0)) !== (int) $payment->gross_amount) {
            return response()->json(['message' => 'Nominal tidak sesuai'], 422);
        }

        $status = $payload['transaction_status'] ?? '';

        // Idempotent: pembayaran yang sudah settlement bersifat final. Notifikasi berikutnya
        // (settlement ulang, atau expire/cancel yang datang terlambat) tidak mengubah data.
        if ($payment->transaction_status === 'settlement') {
            return response()->json(['message' => 'OK']);
        }

        $payment->transaction_status = $status;
        $payment->raw_notification = $payload;

        if ($status === 'settlement') {
            $payment->paid_at = now();

            // Hanya pesanan yang masih menunggu pembayaran yang menjadi "dibayar" (atomik)
            Order::where('_id', $order->getKey())
                ->where('status', 'menunggu_pembayaran')
                ->update(['status' => 'dibayar', 'paid_at' => now()]);
        } elseif (in_array($status, ['expire', 'cancel', 'deny'], true)) {
            $this->orders->closeUnpaid($order, $status === 'expire' ? 'kedaluwarsa' : 'dibatalkan');
        }

        $payment->save();

        return response()->json(['message' => 'OK']);
    }
}
<?php

namespace App\Http\Controllers;

use App\Models\Menu;
use App\Models\Order;
use App\Models\Payment;
use App\Services\MidtransService;
use App\Services\OrderService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use MongoDB\BSON\ObjectId;
use MongoDB\BSON\Regex;

class OrderController extends Controller
{
    private const EXPIRE_MINUTES = 15;

    public function __construct(
        private OrderService $service,
        private MidtransService $midtrans
    ) {}

    private function format(Order $o): array
    {
        return [
            'id' => (string) $o->getKey(),
            'order_code' => $o->order_code,
            'customer_name' => $o->customer_name,
            'table_number' => $o->table_number,
            'notes' => $o->notes,
            'items' => collect($o->items)->map(fn ($i) => [
                'menu_id' => (string) $i['menu_id'],
                'name' => $i['name'],
                'price' => (int) $i['price'],
                'quantity' => (int) $i['quantity'],
                'subtotal' => (int) $i['subtotal'],
            ])->values(),
            'total_amount' => (int) $o->total_amount,
            'status' => $o->status,
            'expires_at' => optional($o->expires_at)->toIso8601String(),
            'paid_at' => optional($o->paid_at)->toIso8601String(),
            'completed_at' => optional($o->completed_at)->toIso8601String(),
            'created_at' => optional($o->created_at)->toIso8601String(),
        ];
    }

    private function formatPayment(?Payment $p): ?array
    {
        if (!$p) {
            return null;
        }

        return [
            'type' => 'qris',
            'qr_url' => $p->qr_url,
            'qr_string' => $p->qr_string,
            'expires_at' => optional($p->expires_at)->toIso8601String(),
        ];
    }

    // POST /api/v1/orders (publik)
    public function store(Request $request)
    {
        $data = $request->validate([
            'customer_name' => 'required|string|max:100',
            'table_number' => 'required|string|max:20',
            'notes' => 'nullable|string|max:300',
            'items' => 'required|array|min:1|max:50',
            'items.*.menu_id' => ['required', 'string', 'regex:/^[a-f0-9]{24}$/i'],
            'items.*.quantity' => 'required|integer|min:1|max:50',
        ]);

        // Gabungkan item dengan menu yang sama
        $requested = [];
        foreach ($data['items'] as $row) {
            $requested[$row['menu_id']] = ($requested[$row['menu_id']] ?? 0) + (int) $row['quantity'];
        }

        // Harga, harga pokok & nama SELALU dari database (bukan dari client)
        $items = [];
        $total = 0;
        foreach ($requested as $menuId => $qty) {
            $menu = Menu::where('is_active', true)->find($menuId);
            if (!$menu) {
                return response()->json(['message' => 'Menu tidak ditemukan atau sudah tidak tersedia'], 422);
            }
            $subtotal = (int) $menu->price * $qty;
            $total += $subtotal;
            $items[] = [
                'menu_id' => new ObjectId($menuId),
                'name' => $menu->name,
                'price' => (int) $menu->price,
                'cost' => (int) ($menu->cost ?? 0), // snapshot harga pokok (HPP) saat pesanan dibuat
                'quantity' => $qty,
                'subtotal' => $subtotal,
            ];
        }

        // Lepaskan stok dari pesanan lain yang sudah lewat batas bayar sebelum mereservasi
        $this->service->expireOverdue();

        // Reservasi stok atomik; bila gagal, kembalikan item yang sudah terpotong
        $reserved = [];
        foreach ($items as $item) {
            if (!$this->service->reserveStock((string) $item['menu_id'], $item['quantity'])) {
                $this->service->releaseStock($reserved);
                return response()->json([
                    'message' => "Stok tidak mencukupi untuk {$item['name']}",
                ], 409);
            }
            $reserved[] = $item;
        }

        try {
            $order = Order::create([
                'order_code' => $this->service->generateCode(),
                'customer_name' => strip_tags($data['customer_name']),
                'table_number' => strip_tags($data['table_number']),
                'notes' => strip_tags($data['notes'] ?? ''),
                'items' => $items,
                'total_amount' => $total,
                'status' => 'menunggu_pembayaran',
                'expires_at' => now()->addMinutes(self::EXPIRE_MINUTES),
            ]);
        } catch (\Throwable $e) {
            $this->service->releaseStock($reserved);
            throw $e;
        }

        // Minta QRIS ke Midtrans; bila gagal, batalkan pesanan dan kembalikan stok
        try {
            $charge = $this->midtrans->chargeQris($order->order_code, $total, self::EXPIRE_MINUTES);
        } catch (\Throwable $e) {
            Log::error('Gagal membuat QRIS: ' . $e->getMessage());
            $this->service->closeUnpaid($order, 'dibatalkan');
            return response()->json(['message' => 'Gagal membuat pembayaran QRIS, coba lagi.'], 502);
        }

        $qrUrl = collect($charge['actions'] ?? [])->firstWhere('name', 'generate-qr-code')['url'] ?? null;

        $payment = Payment::create([
            'order_id' => (string) $order->getKey(),
            'gateway' => 'midtrans',
            'gateway_order_id' => $order->order_code,
            'transaction_id' => $charge['transaction_id'] ?? null,
            'payment_type' => 'qris',
            'gross_amount' => $total,
            'transaction_status' => $charge['transaction_status'] ?? 'pending',
            'qr_string' => $charge['qr_string'] ?? null,
            'qr_url' => $qrUrl,
            'expires_at' => $order->expires_at,
        ]);

        $order->payment_id = (string) $payment->getKey();
        $order->save();

        return response()->json([
            'order_code' => $order->order_code,
            'status' => $order->status,
            'total_amount' => $order->total_amount,
            'payment' => $this->formatPayment($payment),
        ], 201);
    }

    // GET /api/v1/orders/{orderCode} (publik)
    public function show(string $orderCode)
    {
        $order = Order::where('order_code', $orderCode)->first();

        if (!$order) {
            return response()->json(['message' => 'Pesanan tidak ditemukan'], 404);
        }

        // Kedaluwarsa "malas": cek saat dibaca
        if ($order->status === 'menunggu_pembayaran' && $order->expires_at && $order->expires_at->isPast()) {
            $this->service->closeUnpaid($order, 'kedaluwarsa');
            $order = Order::find($order->getKey());
        }

        $result = $this->format($order);

        if ($order->status === 'menunggu_pembayaran' && $order->payment_id) {
            $result['payment'] = $this->formatPayment(Payment::find($order->payment_id));
        }

        return response()->json($result);
    }

    // POST /api/v1/orders/{orderCode}/cancel (publik)
    public function cancel(string $orderCode)
    {
        $order = Order::where('order_code', $orderCode)->first();

        if (!$order) {
            return response()->json(['message' => 'Pesanan tidak ditemukan'], 404);
        }

        if (!$this->service->closeUnpaid($order, 'dibatalkan')) {
            return response()->json(['message' => 'Pesanan tidak dapat dibatalkan'], 409);
        }

        return response()->json(['message' => 'Pesanan dibatalkan']);
    }

    // GET /api/v1/orders (owner, kasir)
    public function index(Request $request)
    {
        $request->validate([
            'status' => 'nullable|in:menunggu_pembayaran,dibayar,diproses,selesai,kedaluwarsa,dibatalkan',
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date',
            'search' => 'nullable|string|max:100',
            'page' => 'nullable|integer|min:1',
            'limit' => 'nullable|integer|min:1|max:100',
        ]);

        $isKasir = auth('api')->user()->role === 'kasir';
        $query = Order::query();

        if ($isKasir) {
            // Kasir hanya melihat antrean aktif
            $allowed = ['dibayar', 'diproses'];
            $status = $request->query('status');
            $query->whereIn('status', $status && in_array($status, $allowed) ? [$status] : $allowed);
        } elseif ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($from = $request->query('date_from')) {
            $query->where('created_at', '>=', Carbon::parse($from)->startOfDay());
        }
        if ($to = $request->query('date_to')) {
            $query->where('created_at', '<=', Carbon::parse($to)->endOfDay());
        }
        if ($search = $request->query('search')) {
            $regex = new Regex(preg_quote($search), 'i');
            $query->where(function ($q) use ($regex) {
                $q->where('order_code', 'regex', $regex)->orWhere('customer_name', 'regex', $regex);
            });
        }

        // Antrean: terlama dulu. Riwayat (owner): terbaru dulu.
        $queueMode = $isKasir || in_array($request->query('status'), ['dibayar', 'diproses'], true);
        $query->orderBy('created_at', $queueMode ? 'asc' : 'desc');

        $paginator = $query->paginate((int) $request->query('limit', 20));

        return response()->json([
            'data' => collect($paginator->items())->map(fn ($o) => $this->format($o))->values(),
            'meta' => [
                'page' => $paginator->currentPage(),
                'limit' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ],
        ]);
    }

    // PATCH /api/v1/orders/{id}/status (owner, kasir)
    public function updateStatus(Request $request, string $id)
    {
        $data = $request->validate([
            'status' => 'required|in:diproses,selesai',
        ]);

        $order = Order::find($id);

        if (!$order) {
            return response()->json(['message' => 'Pesanan tidak ditemukan'], 404);
        }

        // Hanya urutan: dibayar -> diproses -> selesai
        $required = ['diproses' => 'dibayar', 'selesai' => 'diproses'];

        if ($order->status !== $required[$data['status']]) {
            return response()->json([
                'message' => 'Perubahan status tidak valid',
                'errors' => ['status' => ["Status saat ini: {$order->status}"]],
            ], 422);
        }

        $order->status = $data['status'];
        if ($data['status'] === 'selesai') {
            $order->completed_at = now();
        }
        $order->save();

        return response()->json([
            'message' => 'Status pesanan diperbarui',
            'order' => $this->format($order),
        ]);
    }
}

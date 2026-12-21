<?php

namespace App\Services;

use App\Models\Menu;
use App\Models\Order;
use Illuminate\Support\Facades\DB;
use MongoDB\BSON\ObjectId;
use MongoDB\Operation\FindOneAndUpdate;

class OrderService
{
    // Kode unik atomik: CG-20261027-0001
    public function generateCode(): string
    {
        $date = now()->format('Ymd');

        $doc = DB::connection('mongodb')->getCollection('counters')->findOneAndUpdate(
            ['_id' => "order-$date"],
            ['$inc' => ['seq' => 1]],
            ['upsert' => true, 'returnDocument' => FindOneAndUpdate::RETURN_DOCUMENT_AFTER]
        );

        return sprintf('CG-%s-%04d', $date, $doc['seq']);
    }

    // Kurangi stok HANYA jika stok mencukupi (atomik). true = berhasil.
    public function reserveStock(string $menuId, int $qty): bool
    {
        $result = Menu::raw(function ($collection) use ($menuId, $qty) {
            return $collection->updateOne(
                ['_id' => new ObjectId($menuId), 'is_active' => true, 'stock' => ['$gte' => $qty]],
                ['$inc' => ['stock' => -$qty]]
            );
        });

        return $result->getModifiedCount() === 1;
    }

    public function releaseStock(array $items): void
    {
        foreach ($items as $item) {
            Menu::raw(function ($collection) use ($item) {
                return $collection->updateOne(
                    ['_id' => new ObjectId((string) $item['menu_id'])],
                    ['$inc' => ['stock' => (int) $item['quantity']]]
                );
            });
        }
    }

    // Kedaluwarsakan semua pesanan yang melewati batas bayar dan kembalikan stoknya.
    // Dipakai oleh scheduler (orders:expire) dan sebelum membuat pesanan baru,
    // sehingga stok tidak tertahan walaupun scheduler tidak dijalankan.
    public function expireOverdue(): int
    {
        $count = 0;

        Order::where('status', 'menunggu_pembayaran')
            ->where('expires_at', '<=', now())
            ->get()
            ->each(function (Order $order) use (&$count) {
                if ($this->closeUnpaid($order, 'kedaluwarsa')) {
                    $count++;
                }
            });

        return $count;
    }

    // Ubah status ke kedaluwarsa/dibatalkan hanya bila masih menunggu pembayaran, lalu kembalikan stok.
    public function closeUnpaid(Order $order, string $newStatus): bool
    {
        $changed = Order::where('_id', $order->getKey())
            ->where('status', 'menunggu_pembayaran')
            ->update(['status' => $newStatus]);

        if ($changed > 0) {
            $this->releaseStock($order->items);
            return true;
        }

        return false;
    }
}
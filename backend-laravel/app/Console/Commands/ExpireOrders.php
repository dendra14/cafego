<?php

namespace App\Console\Commands;

use App\Models\Order;
use App\Services\OrderService;
use Illuminate\Console\Command;

class ExpireOrders extends Command
{
    protected $signature = 'orders:expire';
    protected $description = 'Kedaluwarsakan pesanan yang belum dibayar dan kembalikan stok';

    public function handle(OrderService $service): int
    {
        $count = 0;

        Order::where('status', 'menunggu_pembayaran')
            ->where('expires_at', '<=', now())
            ->get()
            ->each(function ($order) use ($service, &$count) {
                if ($service->closeUnpaid($order, 'kedaluwarsa')) {
                    $count++;
                }
            });

        $this->info("$count pesanan dikedaluwarsakan.");

        return self::SUCCESS;
    }
}
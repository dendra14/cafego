<?php

namespace App\Console\Commands;

use App\Services\OrderService;
use Illuminate\Console\Command;

class ExpireOrders extends Command
{
    protected $signature = 'orders:expire';
    protected $description = 'Kedaluwarsakan pesanan yang belum dibayar dan kembalikan stok';

    public function handle(OrderService $service): int
    {
        $count = $service->expireOverdue();

        $this->info("$count pesanan dikedaluwarsakan.");

        return self::SUCCESS;
    }
}
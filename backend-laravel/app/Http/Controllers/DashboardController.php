<?php

namespace App\Http\Controllers;

use App\Models\Order;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use MongoDB\BSON\UTCDateTime;

class DashboardController extends Controller
{
    private const PAID = ['dibayar', 'diproses', 'selesai'];
    private const STATUSES = ['menunggu_pembayaran', 'dibayar', 'diproses', 'selesai', 'kedaluwarsa', 'dibatalkan'];

    private function orders()
    {
        return DB::connection('mongodb')->getCollection('orders');
    }

    // GET /api/v1/dashboard/summary
    public function summary()
    {
        $startOfToday = now()->startOfDay();

        $todayRevenue = (int) Order::whereIn('status', self::PAID)
            ->where('paid_at', '>=', $startOfToday)
            ->sum('total_amount');

        $totalRevenue = (int) Order::whereIn('status', self::PAID)->sum('total_amount');

        $byStatus = [];
        foreach (self::STATUSES as $status) {
            $byStatus[$status] = Order::where('status', $status)->count();
        }

        $todayOrders = Order::whereIn('status', self::PAID)
            ->where('paid_at', '>=', $startOfToday)
            ->count();

        return response()->json([
            'today_revenue' => $todayRevenue,
            'total_revenue' => $totalRevenue,
            'today_paid_orders' => $todayOrders,
            'orders_by_status' => $byStatus,
        ]);
    }

    // GET /api/v1/dashboard/revenue?date_from=2026-10-23&date_to=2026-10-29
    public function revenue(Request $request)
    {
        $request->validate([
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date',
        ]);

        $to = $request->filled('date_to') ? Carbon::parse($request->query('date_to'))->endOfDay() : now()->endOfDay();
        $from = $request->filled('date_from') ? Carbon::parse($request->query('date_from'))->startOfDay() : $to->copy()->subDays(6)->startOfDay();

        if ($from->diffInDays($to) > 90) {
            return response()->json(['message' => 'Rentang maksimal 90 hari'], 422);
        }

        $cursor = $this->orders()->aggregate([
            ['$match' => [
                'status' => ['$in' => self::PAID],
                'paid_at' => ['$gte' => new UTCDateTime($from), '$lte' => new UTCDateTime($to)],
            ]],
            ['$group' => [
                '_id' => ['$dateToString' => [
                    'format' => '%Y-%m-%d',
                    'date' => '$paid_at',
                    'timezone' => config('app.timezone'),
                ]],
                'revenue' => ['$sum' => '$total_amount'],
                'orders' => ['$sum' => 1],
            ]],
        ]);

        $perDay = [];
        foreach ($cursor as $row) {
            $perDay[$row['_id']] = ['revenue' => (int) $row['revenue'], 'orders' => (int) $row['orders']];
        }

        // Isi hari tanpa transaksi dengan 0 supaya grafik utuh
        $data = [];
        for ($d = $from->copy(); $d->lte($to); $d->addDay()) {
            $key = $d->format('Y-m-d');
            $data[] = [
                'date' => $key,
                'revenue' => $perDay[$key]['revenue'] ?? 0,
                'orders' => $perDay[$key]['orders'] ?? 0,
            ];
        }

        return response()->json([
            'date_from' => $from->format('Y-m-d'),
            'date_to' => $to->format('Y-m-d'),
            'data' => $data,
        ]);
    }

    // GET /api/v1/dashboard/topmenus?limit=5
    public function topMenus(Request $request)
    {
        $request->validate(['limit' => 'nullable|integer|min:1|max:20']);
        $limit = (int) $request->query('limit', 5);

        $cursor = $this->orders()->aggregate([
            ['$match' => ['status' => ['$in' => self::PAID]]],
            ['$unwind' => '$items'],
            ['$group' => [
                '_id' => '$items.menu_id',
                'name' => ['$last' => '$items.name'],
                'quantity' => ['$sum' => '$items.quantity'],
                'revenue' => ['$sum' => '$items.subtotal'],
            ]],
            ['$sort' => ['quantity' => -1]],
            ['$limit' => $limit],
        ]);

        $data = [];
        foreach ($cursor as $row) {
            $data[] = [
                'menu_id' => (string) $row['_id'],
                'name' => $row['name'],
                'quantity' => (int) $row['quantity'],
                'revenue' => (int) $row['revenue'],
            ];
        }

        return response()->json(['data' => $data]);
    }
}
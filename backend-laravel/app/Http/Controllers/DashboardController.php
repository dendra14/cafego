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

    /**
     * Tahap dasar aggregation: pesanan terbayar dalam rentang waktu, satu dokumen per item.
     * HPP per item diambil dari snapshot pesanan (items.cost). Untuk pesanan lama yang
     * belum punya snapshot, dipakai HPP menu saat ini; jika tidak ada, dianggap 0.
     */
    private function paidPipeline(Carbon $from, Carbon $to): array
    {
        return [
            ['$match' => [
                'status' => ['$in' => self::PAID],
                'paid_at' => ['$gte' => new UTCDateTime($from), '$lte' => new UTCDateTime($to)],
            ]],
            ['$unwind' => '$items'],
            ['$lookup' => [
                'from' => 'menus',
                'localField' => 'items.menu_id',
                'foreignField' => '_id',
                'as' => 'menu_doc',
            ]],
            ['$addFields' => [
                'unit_cost' => ['$ifNull' => [
                    '$items.cost',
                    ['$ifNull' => [['$arrayElemAt' => ['$menu_doc.cost', 0]], 0]],
                ]],
            ]],
            ['$addFields' => [
                'line_cogs' => ['$multiply' => ['$unit_cost', '$items.quantity']],
            ]],
        ];
    }

    private function margin(int $revenue, int $profit): float
    {
        return $revenue > 0 ? round($profit / $revenue * 100, 1) : 0.0;
    }

    // Total HPP pada rentang waktu
    private function cogsBetween(Carbon $from, Carbon $to): int
    {
        $cursor = $this->orders()->aggregate(array_merge($this->paidPipeline($from, $to), [
            ['$group' => ['_id' => null, 'cogs' => ['$sum' => '$line_cogs']]],
        ]));

        foreach ($cursor as $row) {
            return (int) round($row['cogs']);
        }

        return 0;
    }

    // GET /api/v1/dashboard/summary
    public function summary()
    {
        $startOfToday = now()->startOfDay();

        $todayRevenue = (int) Order::whereIn('status', self::PAID)
            ->where('paid_at', '>=', $startOfToday)
            ->sum('total_amount');

        $totalRevenue = (int) Order::whereIn('status', self::PAID)->sum('total_amount');

        $todayCogs = $this->cogsBetween($startOfToday, now()->endOfDay());
        $totalCogs = $this->cogsBetween(Carbon::create(2000, 1, 1), now()->addDay());

        $byStatus = [];
        foreach (self::STATUSES as $status) {
            $byStatus[$status] = Order::where('status', $status)->count();
        }

        $todayOrders = Order::whereIn('status', self::PAID)
            ->where('paid_at', '>=', $startOfToday)
            ->count();

        return response()->json([
            'today_revenue' => $todayRevenue,
            'today_cogs' => $todayCogs,
            'today_gross_profit' => $todayRevenue - $todayCogs,
            'total_revenue' => $totalRevenue,
            'total_cogs' => $totalCogs,
            'total_gross_profit' => $totalRevenue - $totalCogs,
            'today_paid_orders' => $todayOrders,
            'orders_by_status' => $byStatus,
        ]);
    }

    // GET /api/v1/dashboard/revenue?date_from=&date_to=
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

    /**
     * GET /api/v1/dashboard/report?group_by=day|week|month&date_from=&date_to=
     * Laporan omset, harga pokok (HPP), dan laba kotor per periode + rincian per menu.
     */
    public function report(Request $request)
    {
        $request->validate([
            'group_by' => 'nullable|in:day,week,month',
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date',
        ]);

        $groupBy = $request->query('group_by', 'day');
        $to = $request->filled('date_to') ? Carbon::parse($request->query('date_to'))->endOfDay() : now()->endOfDay();
        $from = $request->filled('date_from') ? Carbon::parse($request->query('date_from'))->startOfDay() : $to->copy()->subDays(6)->startOfDay();

        if ($from->gt($to)) {
            return response()->json(['message' => 'Tanggal awal tidak boleh melebihi tanggal akhir'], 422);
        }

        if ($from->diffInDays($to) > 366) {
            return response()->json(['message' => 'Rentang maksimal 1 tahun'], 422);
        }

        $format = match ($groupBy) {
            'week' => '%G-W%V',
            'month' => '%Y-%m',
            default => '%Y-%m-%d',
        };

        // ---- Per periode ----
        $cursor = $this->orders()->aggregate(array_merge($this->paidPipeline($from, $to), [
            ['$group' => [
                '_id' => ['$dateToString' => [
                    'format' => $format,
                    'date' => '$paid_at',
                    'timezone' => config('app.timezone'),
                ]],
                'order_ids' => ['$addToSet' => '$_id'],
                'revenue' => ['$sum' => '$items.subtotal'],
                'cogs' => ['$sum' => '$line_cogs'],
            ]],
            ['$project' => [
                'orders' => ['$size' => '$order_ids'],
                'revenue' => 1,
                'cogs' => 1,
            ]],
        ]));

        $found = [];
        foreach ($cursor as $row) {
            $found[$row['_id']] = [
                'orders' => (int) $row['orders'],
                'revenue' => (int) round($row['revenue']),
                'cogs' => (int) round($row['cogs']),
            ];
        }

        $rows = [];
        $totals = ['orders' => 0, 'revenue' => 0, 'cogs' => 0];

        foreach ($this->periods($from, $to, $groupBy) as $key => $period) {
            $orders = $found[$key]['orders'] ?? 0;
            $revenue = $found[$key]['revenue'] ?? 0;
            $cogs = $found[$key]['cogs'] ?? 0;
            $profit = $revenue - $cogs;

            $rows[] = [
                'key' => $key,
                'start' => $period['start'],
                'end' => $period['end'],
                'orders' => $orders,
                'revenue' => $revenue,
                'cogs' => $cogs,
                'gross_profit' => $profit,
                'margin' => $this->margin($revenue, $profit),
            ];

            $totals['orders'] += $orders;
            $totals['revenue'] += $revenue;
            $totals['cogs'] += $cogs;
        }

        $totals['gross_profit'] = $totals['revenue'] - $totals['cogs'];
        $totals['margin'] = $this->margin($totals['revenue'], $totals['gross_profit']);

        // ---- Per menu ----
        $menuCursor = $this->orders()->aggregate(array_merge($this->paidPipeline($from, $to), [
            ['$group' => [
                '_id' => '$items.menu_id',
                'name' => ['$last' => '$items.name'],
                'quantity' => ['$sum' => '$items.quantity'],
                'revenue' => ['$sum' => '$items.subtotal'],
                'cogs' => ['$sum' => '$line_cogs'],
            ]],
            ['$sort' => ['quantity' => -1]],
            ['$limit' => 100],
        ]));

        $menus = [];
        foreach ($menuCursor as $row) {
            $revenue = (int) round($row['revenue']);
            $cogs = (int) round($row['cogs']);

            $menus[] = [
                'menu_id' => (string) $row['_id'],
                'name' => $row['name'],
                'quantity' => (int) $row['quantity'],
                'revenue' => $revenue,
                'cogs' => $cogs,
                'gross_profit' => $revenue - $cogs,
            ];
        }

        return response()->json([
            'group_by' => $groupBy,
            'date_from' => $from->format('Y-m-d'),
            'date_to' => $to->format('Y-m-d'),
            'rows' => $rows,
            'totals' => $totals,
            'menus' => $menus,
        ]);
    }

    // Daftar periode (hari/minggu/bulan) dari awal sampai akhir, agar periode tanpa transaksi tetap tampil 0
    private function periods(Carbon $from, Carbon $to, string $groupBy): array
    {
        $list = [];

        $cursor = match ($groupBy) {
            'week' => $from->copy()->startOfWeek(),
            'month' => $from->copy()->startOfMonth(),
            default => $from->copy()->startOfDay(),
        };

        while ($cursor->lte($to)) {
            if ($groupBy === 'week') {
                $key = $cursor->format('o') . '-W' . $cursor->format('W');
                $start = $cursor->copy();
                $end = $cursor->copy()->endOfWeek();
                $next = $cursor->copy()->addWeek();
            } elseif ($groupBy === 'month') {
                $key = $cursor->format('Y-m');
                $start = $cursor->copy();
                $end = $cursor->copy()->endOfMonth();
                $next = $cursor->copy()->addMonth();
            } else {
                $key = $cursor->format('Y-m-d');
                $start = $cursor->copy();
                $end = $cursor->copy();
                $next = $cursor->copy()->addDay();
            }

            $list[$key] = ['start' => $start->format('Y-m-d'), 'end' => $end->format('Y-m-d')];
            $cursor = $next;
        }

        return $list;
    }
}

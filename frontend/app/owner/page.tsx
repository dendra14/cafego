"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { api, logout } from "@/lib/api";
import { useAuthGuard } from "@/lib/useAuthGuard";

interface Menu {
  id: string;
  name: string;
  category: string;
  price: number;
  cost?: number;
  stock: number;
  image?: string;
  description?: string;
}

interface Order {
  id: string;
  order_code: string;
  customer_name: string;
  table_number: string;
  total_amount: number;
  status: string;
}

interface Summary {
  today_revenue: number;
  today_cogs: number;
  today_gross_profit: number;
  total_revenue: number;
  total_cogs: number;
  total_gross_profit: number;
  today_paid_orders: number;
  orders_by_status: Record<string, number>;
}

interface TopMenu {
  menu_id: string;
  name: string;
  quantity: number;
}

type GroupBy = "day" | "week" | "month";

interface ReportRow {
  key: string;
  start: string;
  end: string;
  orders: number;
  revenue: number;
  cogs: number;
  gross_profit: number;
  margin: number;
}

interface ReportMenu {
  menu_id: string;
  name: string;
  quantity: number;
  revenue: number;
  cogs: number;
  gross_profit: number;
}

interface Report {
  group_by: GroupBy;
  date_from: string;
  date_to: string;
  rows: ReportRow[];
  totals: {
    orders: number;
    revenue: number;
    cogs: number;
    gross_profit: number;
    margin: number;
  };
  menus: ReportMenu[];
}

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=100&h=100&fit=crop";

// ---------- Helper tanggal & format ----------
const pad = (n: number) => String(n).padStart(2, "0");
const toInputDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const fmtDate = (s: string) =>
  parseYmd(s).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const fmtDayMonth = (s: string) =>
  parseYmd(s).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
const formatRp = (num: number) =>
  "Rp " + Math.round(num).toLocaleString("id-ID");

const rowLabel = (r: ReportRow, g: GroupBy) => {
  if (g === "day") return fmtDate(r.start);
  if (g === "week") return `${fmtDayMonth(r.start)} – ${fmtDate(r.end)}`;
  return parseYmd(r.start).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });
};

const shortLabel = (r: ReportRow, g: GroupBy) => {
  if (g === "day")
    return `${pad(parseYmd(r.start).getDate())}/${pad(parseYmd(r.start).getMonth() + 1)}`;
  if (g === "week") return fmtDayMonth(r.start);
  return parseYmd(r.start).toLocaleDateString("id-ID", { month: "short" });
};

const lastDaysRange = (days: number): [string, string] => {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - (days - 1));
  return [toInputDate(from), toInputDate(to)];
};

const monthsRange = (monthsBack: number): [string, string] => {
  const to = new Date();
  const from = new Date(to.getFullYear(), to.getMonth() - monthsBack, 1);
  return [toInputDate(from), toInputDate(to)];
};

const GROUP_LABEL: Record<GroupBy, string> = {
  day: "Harian",
  week: "Mingguan",
  month: "Bulanan",
};

const marginHint = (price: number, cost: number) => {
  if (price <= 0) return "";
  if (cost > price) return "⚠️ HPP lebih besar dari harga jual (rugi)";
  return `Laba per porsi ${formatRp(price - cost)} (${Math.round(((price - cost) / price) * 100)}%)`;
};

export default function OwnerDashboard() {
  const ready = useAuthGuard(["owner"]);
  const router = useRouter();

  const [menus, setMenus] = useState<Menu[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [topMenus, setTopMenus] = useState<TopMenu[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Laporan
  const [groupBy, setGroupBy] = useState<GroupBy>("day");
  const [[dateFrom, dateTo], setRange] = useState<[string, string]>(
    lastDaysRange(7),
  );
  const [report, setReport] = useState<Report | null>(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState("");

  // State Modal
  const [showStockModal, setShowStockModal] = useState(false);
  const [showAddMenuModal, setShowAddMenuModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  // State Form
  const [newMenu, setNewMenu] = useState({
    name: "",
    category: "Coffee",
    price: 0,
    cost: 0,
    stock: 20,
    image: "",
    description: "",
  });
  const [editingMenu, setEditingMenu] = useState<Menu | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const isFetching = useRef(false);

  const fetchOwnerData = useCallback(async () => {
    if (isFetching.current) return;
    isFetching.current = true;

    try {
      const [resMenus, resOrders, resSummary, resTop] = await Promise.all([
        api("/menus?limit=100", { auth: true }),
        api("/orders?limit=50", { auth: true }),
        api("/dashboard/summary", { auth: true }),
        api("/dashboard/topmenus?limit=5", { auth: true }),
      ]);

      setMenus(resMenus.data || []);
      setOrders(resOrders.data || []);
      setSummary(resSummary);
      setTopMenus(resTop.data || []);
      setLastUpdated(new Date());
    } catch (err) {
      console.error("Gagal memuat data:", err);
    } finally {
      isFetching.current = false;
      setIsLoading(false);
    }
  }, []);

  const fetchReport = useCallback(async () => {
    if (dateFrom > dateTo) {
      setReportError("Tanggal awal tidak boleh melebihi tanggal akhir.");
      setReportLoading(false);
      return;
    }
    try {
      const r = await api(
        `/dashboard/report?group_by=${groupBy}&date_from=${dateFrom}&date_to=${dateTo}`,
        { auth: true },
      );
      setReport(r);
      setReportError("");
    } catch (err: any) {
      setReportError(err.message || "Gagal memuat laporan.");
    } finally {
      setReportLoading(false);
    }
  }, [groupBy, dateFrom, dateTo]);

  // Data dashboard: refresh otomatis tiap 30 detik
  useEffect(() => {
    if (!ready) return;
    document.title = "CafeGo - Owner Dashboard";
    fetchOwnerData();
    const interval = setInterval(fetchOwnerData, 30000);
    return () => clearInterval(interval);
  }, [ready, fetchOwnerData]);

  // Laporan: dimuat ulang saat filter berubah + refresh otomatis tiap 30 detik
  useEffect(() => {
    if (!ready) return;
    setReportLoading(true);
    fetchReport();
    const interval = setInterval(fetchReport, 30000);
    return () => clearInterval(interval);
  }, [ready, fetchReport]);

  const changeGroup = (g: GroupBy) => {
    setGroupBy(g);
    if (g === "day") setRange(lastDaysRange(7));
    if (g === "week") setRange(lastDaysRange(56));
    if (g === "month") setRange(monthsRange(5));
  };

  const handleUpdateStock = async (menuId: string, newStock: number) => {
    try {
      await api(`/menus/${menuId}/stock`, {
        method: "PATCH",
        auth: true,
        body: JSON.stringify({ stock: newStock }),
      });
      setMenus((prev) =>
        prev.map((m) => (m.id === menuId ? { ...m, stock: newStock } : m)),
      );
    } catch (err: any) {
      alert(err.message || "Gagal memperbarui stok.");
    }
  };

  const handleAddMenuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!newMenu.name.trim() || newMenu.price <= 0) {
      setFormError("Isi nama menu dan harga jual dengan benar.");
      return;
    }
    setIsSubmitting(true);
    try {
      await api("/menus", {
        method: "POST",
        auth: true,
        body: JSON.stringify(newMenu),
      });
      setShowAddMenuModal(false);
      setNewMenu({
        name: "",
        category: "Coffee",
        price: 0,
        cost: 0,
        stock: 20,
        image: "",
        description: "",
      });
      await fetchOwnerData();
    } catch (err: any) {
      setFormError(err.message || "Gagal menambahkan menu.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditMenuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMenu) return;
    setFormError("");
    setIsSubmitting(true);
    try {
      await api(`/menus/${editingMenu.id}`, {
        method: "PUT",
        auth: true,
        body: JSON.stringify({
          name: editingMenu.name,
          category: editingMenu.category,
          price: editingMenu.price,
          cost: editingMenu.cost ?? 0,
          image: editingMenu.image || "",
        }),
      });
      setShowEditModal(false);
      setEditingMenu(null);
      await Promise.all([fetchOwnerData(), fetchReport()]);
    } catch (err: any) {
      setFormError(err.message || "Gagal mengupdate menu.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMenu = async (menuId: string, menuName: string) => {
    if (
      !confirm(
        `Arsipkan menu "${menuName}"? Menu tidak akan tampil di halaman customer.`,
      )
    )
      return;
    try {
      await api(`/menus/${menuId}`, { method: "DELETE", auth: true });
      setMenus((prev) => prev.filter((m) => m.id !== menuId));
    } catch (err: any) {
      alert(err.message || "Gagal mengarsipkan menu.");
    }
  };

  const totalStok = menus.reduce((sum, m) => sum + m.stock, 0);
  const menuMenipis = menus.filter((m) => m.stock <= 10).length;
  const activeOrders = orders.filter((o) =>
    ["dibayar", "diproses"].includes(o.status),
  );
  const todayMargin =
    summary && summary.today_revenue > 0
      ? Math.round(
          (summary.today_gross_profit / summary.today_revenue) * 1000,
        ) / 10
      : 0;
  const maxRevenue = report
    ? Math.max(1, ...report.rows.map((r) => r.revenue))
    : 1;

  if (!ready) return null;

  return (
    <>
      <style>{`@media print { @page { size: A4; margin: 14mm; } body { background: #fff !important; } }`}</style>

      {/* ================= TAMPILAN LAYAR ================= */}
      <div className="print:hidden min-h-screen bg-slate-50 font-sans text-slate-800">
        {/* Header */}
        <header className="bg-white border-b border-slate-100 px-6 py-4 flex justify-between items-center sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#3e2723] rounded-xl flex items-center justify-center text-white text-lg">
              ☕
            </div>
            <div>
              <h1 className="font-bold text-gray-800 text-lg leading-none">
                CafeGo
              </h1>
              <p className="text-xs text-gray-500">Panel Owner</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {lastUpdated && (
              <p className="text-xs text-slate-400 hidden sm:block">
                Update: {lastUpdated.toLocaleTimeString("id-ID")}
              </p>
            )}
            <span className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-full border border-slate-100 shadow-sm">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
              </span>
              <span className="text-xs font-bold text-green-600">Live</span>
            </span>
            <button
              onClick={() => router.push("/")}
              className="text-sm px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium"
            >
              Menu Customer
            </button>
            <button
              onClick={logout}
              className="text-sm px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-medium"
            >
              Keluar
            </button>
          </div>
        </header>

        <div className="max-w-7xl mx-auto p-6 md:p-8 space-y-8">
          {/* KARTU ANALITIK */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 hover:shadow-md transition">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Omset Hari Ini
              </p>
              <h2 className="text-3xl font-black text-emerald-600 mt-2">
                {isLoading ? "..." : formatRp(summary?.today_revenue ?? 0)}
              </h2>
              <p className="text-sm text-slate-500 mt-2">
                {summary?.today_paid_orders ?? 0} pesanan terbayar · Total{" "}
                {formatRp(summary?.total_revenue ?? 0)}
              </p>
            </div>

            <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 hover:shadow-md transition">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Laba Kotor Hari Ini
              </p>
              <h2 className="text-3xl font-black text-indigo-600 mt-2">
                {isLoading ? "..." : formatRp(summary?.today_gross_profit ?? 0)}
              </h2>
              <p className="text-sm text-slate-500 mt-2">
                Margin {todayMargin}% · Total{" "}
                {formatRp(summary?.total_gross_profit ?? 0)}
              </p>
            </div>

            <div
              onClick={() => setShowStockModal(true)}
              className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 hover:shadow-md transition cursor-pointer group hover:border-blue-200"
            >
              <div className="flex justify-between items-start">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Ketersediaan Stok
                </p>
                <span className="text-[10px] font-bold bg-blue-50 text-blue-600 px-2 py-1 rounded-full group-hover:bg-blue-600 group-hover:text-white transition">
                  Kelola
                </span>
              </div>
              <h2
                className={`text-3xl font-black mt-2 ${menuMenipis > 0 ? "text-red-500" : "text-emerald-600"}`}
              >
                {totalStok} Porsi
              </h2>
              <p className="text-sm text-slate-500 mt-2">
                {menuMenipis > 0
                  ? `${menuMenipis} menu stok menipis ⚠️`
                  : `${menus.length} menu tersedia`}
              </p>
            </div>

            <button
              onClick={() => {
                setFormError("");
                setShowAddMenuModal(true);
              }}
              className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 hover:shadow-md transition cursor-pointer group hover:border-blue-200 text-left"
            >
              <div className="w-10 h-10 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-600 text-xl font-bold group-hover:scale-110 transition">
                +
              </div>
              <h3 className="text-xl font-black mt-3">Tambah Menu</h3>
              <p className="text-xs text-slate-400 font-medium mt-1">
                Buat menu baru beserta harga pokoknya
              </p>
            </button>
          </div>

          {/* ================= LAPORAN PENJUALAN ================= */}
          <section className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-800">
                  Laporan Omset & Laba Kotor
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Laba kotor = omset − harga pokok (HPP) barang yang terjual.
                  Hanya pesanan yang sudah dibayar.
                </p>
              </div>
              <button
                onClick={() => window.print()}
                disabled={!report}
                className="self-start lg:self-auto inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-5 py-3 rounded-2xl font-bold text-sm shadow-lg transition"
              >
                🖨️ Cetak Laporan
              </button>
            </div>

            {/* Filter */}
            <div className="flex flex-col xl:flex-row xl:items-end gap-4">
              <div className="flex bg-slate-100 rounded-2xl p-1 w-fit">
                {(["day", "week", "month"] as GroupBy[]).map((g) => (
                  <button
                    key={g}
                    onClick={() => changeGroup(g)}
                    className={`px-4 py-2 rounded-xl text-sm font-bold transition ${
                      groupBy === g
                        ? "bg-white text-slate-900 shadow"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {GROUP_LABEL[g]}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  { label: "7 Hari", fn: () => setRange(lastDaysRange(7)) },
                  { label: "30 Hari", fn: () => setRange(lastDaysRange(30)) },
                  { label: "Bulan Ini", fn: () => setRange(monthsRange(0)) },
                  { label: "3 Bulan", fn: () => setRange(monthsRange(2)) },
                  { label: "6 Bulan", fn: () => setRange(monthsRange(5)) },
                ].map((p) => (
                  <button
                    key={p.label}
                    onClick={p.fn}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex items-end gap-2 xl:ml-auto">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">
                    Dari
                  </label>
                  <input
                    type="date"
                    value={dateFrom}
                    max={dateTo}
                    onChange={(e) => setRange([e.target.value, dateTo])}
                    className="block mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">
                    Sampai
                  </label>
                  <input
                    type="date"
                    value={dateTo}
                    min={dateFrom}
                    onChange={(e) => setRange([dateFrom, e.target.value])}
                    className="block mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold"
                  />
                </div>
              </div>
            </div>

            {reportError && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm">
                {reportError}
              </div>
            )}

            {reportLoading && !report ? (
              <p className="text-center text-slate-400 py-10 animate-pulse">
                Memuat laporan...
              </p>
            ) : report ? (
              <>
                {/* Ringkasan */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  {[
                    {
                      label: "Pesanan",
                      value: String(report.totals.orders),
                      color: "text-slate-800",
                    },
                    {
                      label: "Omset",
                      value: formatRp(report.totals.revenue),
                      color: "text-emerald-600",
                    },
                    {
                      label: "Harga Pokok (HPP)",
                      value: formatRp(report.totals.cogs),
                      color: "text-amber-600",
                    },
                    {
                      label: "Laba Kotor",
                      value: formatRp(report.totals.gross_profit),
                      color: "text-indigo-600",
                    },
                    {
                      label: "Margin",
                      value: `${report.totals.margin}%`,
                      color: "text-slate-800",
                    },
                  ].map((c) => (
                    <div
                      key={c.label}
                      className="bg-slate-50 rounded-2xl p-4 border border-slate-100"
                    >
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {c.label}
                      </p>
                      <p className={`text-lg font-black mt-1 ${c.color}`}>
                        {c.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Grafik */}
                <div>
                  <div className="flex items-center gap-4 mb-3 text-xs font-bold text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-emerald-400"></span>
                      Omset
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-indigo-500"></span>
                      Laba kotor
                    </span>
                  </div>
                  <div className="overflow-x-auto pb-2">
                    <div
                      className="flex items-end gap-2 h-52 min-w-full"
                      style={{ width: Math.max(report.rows.length * 44, 0) }}
                    >
                      {report.rows.map((r) => (
                        <div
                          key={r.key}
                          className="flex flex-col items-center justify-end h-full flex-1 min-w-[36px]"
                          title={`${rowLabel(r, groupBy)}\nOmset: ${formatRp(r.revenue)}\nHPP: ${formatRp(r.cogs)}\nLaba kotor: ${formatRp(r.gross_profit)}`}
                        >
                          <div className="flex items-end gap-0.5 w-full flex-1">
                            <div
                              className="flex-1 bg-emerald-400 rounded-t"
                              style={{
                                height: `${(r.revenue / maxRevenue) * 100}%`,
                                minHeight: r.revenue > 0 ? 3 : 0,
                              }}
                            />
                            <div
                              className="flex-1 bg-indigo-500 rounded-t"
                              style={{
                                height: `${(Math.max(r.gross_profit, 0) / maxRevenue) * 100}%`,
                                minHeight: r.gross_profit > 0 ? 3 : 0,
                              }}
                            />
                          </div>
                          <p className="text-[10px] font-semibold text-slate-400 mt-1 whitespace-nowrap">
                            {shortLabel(r, groupBy)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Tabel periode */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
                        <th className="py-3 pr-4">Periode</th>
                        <th className="py-3 pr-4 text-right">Pesanan</th>
                        <th className="py-3 pr-4 text-right">Omset</th>
                        <th className="py-3 pr-4 text-right">HPP</th>
                        <th className="py-3 pr-4 text-right">Laba Kotor</th>
                        <th className="py-3 text-right">Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...report.rows].reverse().map((r) => (
                        <tr
                          key={r.key}
                          className="border-b border-slate-50 hover:bg-slate-50"
                        >
                          <td className="py-3 pr-4 font-semibold text-slate-700">
                            {rowLabel(r, groupBy)}
                          </td>
                          <td className="py-3 pr-4 text-right">{r.orders}</td>
                          <td className="py-3 pr-4 text-right font-semibold text-emerald-600">
                            {formatRp(r.revenue)}
                          </td>
                          <td className="py-3 pr-4 text-right text-amber-600">
                            {formatRp(r.cogs)}
                          </td>
                          <td className="py-3 pr-4 text-right font-bold text-indigo-600">
                            {formatRp(r.gross_profit)}
                          </td>
                          <td className="py-3 text-right text-slate-500">
                            {r.margin}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="font-black text-slate-800 bg-slate-50">
                        <td className="py-3 px-2">TOTAL</td>
                        <td className="py-3 pr-4 text-right">
                          {report.totals.orders}
                        </td>
                        <td className="py-3 pr-4 text-right">
                          {formatRp(report.totals.revenue)}
                        </td>
                        <td className="py-3 pr-4 text-right">
                          {formatRp(report.totals.cogs)}
                        </td>
                        <td className="py-3 pr-4 text-right">
                          {formatRp(report.totals.gross_profit)}
                        </td>
                        <td className="py-3 text-right">
                          {report.totals.margin}%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Per menu */}
                <div>
                  <h3 className="text-base font-black text-slate-800 mb-3">
                    Rincian Penjualan per Menu
                  </h3>
                  {report.menus.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      Belum ada penjualan pada rentang ini.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
                            <th className="py-3 pr-4">Menu</th>
                            <th className="py-3 pr-4 text-right">Terjual</th>
                            <th className="py-3 pr-4 text-right">Omset</th>
                            <th className="py-3 pr-4 text-right">HPP</th>
                            <th className="py-3 text-right">Laba Kotor</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.menus.map((m) => (
                            <tr
                              key={m.menu_id}
                              className="border-b border-slate-50"
                            >
                              <td className="py-3 pr-4 font-semibold text-slate-700">
                                {m.name}
                              </td>
                              <td className="py-3 pr-4 text-right">
                                {m.quantity}
                              </td>
                              <td className="py-3 pr-4 text-right text-emerald-600">
                                {formatRp(m.revenue)}
                              </td>
                              <td className="py-3 pr-4 text-right text-amber-600">
                                {formatRp(m.cogs)}
                              </td>
                              <td className="py-3 text-right font-bold text-indigo-600">
                                {formatRp(m.gross_profit)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </section>

          {/* PANEL BAWAH */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Monitoring menu */}
            <div className="lg:col-span-2 bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex flex-col h-[500px]">
              <div className="flex justify-between items-center mb-5">
                <h2 className="text-xl font-black text-slate-800">
                  Monitoring Menu
                </h2>
                <span className="text-xs font-bold bg-slate-100 text-slate-500 px-3 py-1 rounded-full">
                  {menus.length} Item
                </span>
              </div>
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {isLoading ? (
                  <p className="text-center text-slate-400 mt-10 animate-pulse">
                    Menghubungkan ke database...
                  </p>
                ) : menus.length === 0 ? (
                  <p className="text-center text-slate-400 mt-10">
                    Belum ada menu.
                  </p>
                ) : (
                  menus.map((menu) => (
                    <div
                      key={menu.id}
                      className="flex justify-between items-center p-4 border border-slate-100 rounded-2xl hover:bg-slate-50 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={menu.image || DEFAULT_IMAGE}
                          alt={menu.name}
                          className="w-12 h-12 rounded-xl object-cover bg-slate-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 truncate">
                            {menu.name}
                          </p>
                          <p className="text-xs font-bold text-slate-400 uppercase mt-0.5">
                            {menu.category} · Jual {formatRp(menu.price)}
                          </p>
                          <p className="text-xs font-semibold text-amber-600 mt-0.5">
                            HPP {formatRp(menu.cost ?? 0)} · Laba{" "}
                            {formatRp(menu.price - (menu.cost ?? 0))}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-black ${
                            menu.stock > 10
                              ? "bg-green-100 text-green-700"
                              : "bg-red-100 text-red-700 animate-pulse"
                          }`}
                        >
                          {menu.stock} porsi
                        </span>
                        <button
                          onClick={() => {
                            setFormError("");
                            setEditingMenu(menu);
                            setShowEditModal(true);
                          }}
                          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-blue-600 text-slate-500 text-xs transition flex items-center justify-center"
                          title="Edit menu"
                        >
                          ✏️
                        </button>
                        <button
                          onClick={() => handleDeleteMenu(menu.id, menu.name)}
                          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-red-50 hover:text-red-600 text-slate-500 text-xs transition flex items-center justify-center"
                          title="Arsipkan menu"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Sidebar kanan */}
            <div className="flex flex-col gap-5">
              <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-5">
                <h2 className="text-base font-black text-slate-800 mb-4">
                  🏆 Menu Terlaris
                </h2>
                {isLoading ? (
                  <p className="text-sm text-slate-400 animate-pulse">
                    Memuat...
                  </p>
                ) : topMenus.length === 0 ? (
                  <p className="text-sm text-slate-400">Belum ada data.</p>
                ) : (
                  <div className="space-y-3">
                    {topMenus.map((m, i) => (
                      <div
                        key={m.menu_id}
                        className="flex justify-between items-center"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${
                              i === 0
                                ? "bg-yellow-400 text-white"
                                : i === 1
                                  ? "bg-slate-300 text-white"
                                  : i === 2
                                    ? "bg-amber-600 text-white"
                                    : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {i + 1}
                          </span>
                          <p className="text-sm font-bold text-slate-800 truncate max-w-[120px]">
                            {m.name}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-slate-500">
                          {m.quantity} terjual
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-5">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-base font-black text-slate-800">
                    Antrean Aktif
                  </h2>
                  <span className="text-xs font-bold bg-amber-100 text-amber-600 px-2 py-1 rounded-full">
                    {activeOrders.length} pesanan
                  </span>
                </div>
                {isLoading ? (
                  <p className="text-sm text-slate-400 animate-pulse">
                    Memuat...
                  </p>
                ) : activeOrders.length === 0 ? (
                  <div className="text-center py-4 text-slate-300">
                    <p className="text-2xl mb-1">☕</p>
                    <p className="text-sm">Tidak ada antrean</p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-48 overflow-y-auto">
                    {activeOrders.map((o) => (
                      <div
                        key={o.id}
                        className="flex justify-between items-center p-3 bg-slate-50 rounded-xl"
                      >
                        <div>
                          <p className="font-bold text-sm text-slate-800">
                            {o.customer_name}
                          </p>
                          <p className="text-xs text-slate-400">
                            Meja {o.table_number}
                          </p>
                        </div>
                        <div className="text-right">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              o.status === "dibayar"
                                ? "bg-yellow-100 text-yellow-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {o.status === "dibayar" ? "Menunggu" : "Diproses"}
                          </span>
                          <p className="text-xs font-bold text-slate-600 mt-1">
                            {formatRp(o.total_amount)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {summary && (
                <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-5">
                  <h2 className="text-base font-black text-slate-800 mb-3">
                    Ringkasan Status
                  </h2>
                  <div className="space-y-2">
                    {Object.entries(summary.orders_by_status).map(
                      ([status, count]) => (
                        <div
                          key={status}
                          className="flex justify-between text-sm"
                        >
                          <span className="text-slate-500 capitalize">
                            {status.replace("_", " ")}
                          </span>
                          <span className="font-bold text-slate-800">
                            {count}
                          </span>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* MODAL EDIT MENU */}
        {showEditModal && editingMenu && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b pb-4">
                <h3 className="text-xl font-black">Edit Menu</h3>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 font-bold text-slate-500"
                >
                  ✕
                </button>
              </div>
              {formError && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm">
                  {formError}
                </div>
              )}
              <form onSubmit={handleEditMenuSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">
                    Nama Menu
                  </label>
                  <input
                    type="text"
                    required
                    value={editingMenu.name}
                    onChange={(e) =>
                      setEditingMenu({ ...editingMenu, name: e.target.value })
                    }
                    className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">
                    Kategori
                  </label>
                  <select
                    value={editingMenu.category}
                    onChange={(e) =>
                      setEditingMenu({
                        ...editingMenu,
                        category: e.target.value,
                      })
                    }
                    className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm bg-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="Coffee">Coffee</option>
                    <option value="Non Coffee">Non Coffee</option>
                    <option value="Pastries">Pastries</option>
                    <option value="Food">Food</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase">
                      Harga Jual (Rp)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={editingMenu.price}
                      onChange={(e) =>
                        setEditingMenu({
                          ...editingMenu,
                          price: parseInt(e.target.value) || 0,
                        })
                      }
                      className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase">
                      Harga Pokok / HPP (Rp)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={editingMenu.cost ?? 0}
                      onChange={(e) =>
                        setEditingMenu({
                          ...editingMenu,
                          cost: parseInt(e.target.value) || 0,
                        })
                      }
                      className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
                <p
                  className={`text-xs font-semibold ${(editingMenu.cost ?? 0) > editingMenu.price ? "text-red-600" : "text-emerald-600"}`}
                >
                  {marginHint(editingMenu.price, editingMenu.cost ?? 0)}
                </p>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">
                    URL Foto
                  </label>
                  <input
                    type="text"
                    value={editingMenu.image || ""}
                    onChange={(e) =>
                      setEditingMenu({ ...editingMenu, image: e.target.value })
                    }
                    placeholder="https://..."
                    className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                {editingMenu.image && (
                  <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-100">
                    <img
                      src={editingMenu.image}
                      alt="Preview"
                      className="w-12 h-12 rounded-xl object-cover"
                    />
                    <p className="text-xs text-slate-500">Preview foto</p>
                  </div>
                )}
                <p className="text-[11px] text-slate-400">
                  Perubahan HPP hanya memengaruhi pesanan berikutnya. Laba
                  pesanan yang sudah terjadi tidak berubah.
                </p>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-3.5 rounded-2xl font-bold text-sm"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-2xl font-bold shadow-lg text-sm disabled:opacity-60"
                  >
                    {isSubmitting ? "Menyimpan..." : "Simpan"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL KELOLA STOK */}
        {showStockModal && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl space-y-5">
              <div className="flex justify-between items-center border-b pb-4">
                <div>
                  <h3 className="text-xl font-black">Kelola Stok</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Tambah atau kurangi stok per menu
                  </p>
                </div>
                <button
                  onClick={() => setShowStockModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 font-bold text-slate-500"
                >
                  ✕
                </button>
              </div>
              <div className="max-h-[350px] overflow-y-auto space-y-3">
                {menus.map((menu) => (
                  <div
                    key={menu.id}
                    className="flex justify-between items-center p-3.5 bg-slate-50 rounded-2xl border border-slate-100"
                  >
                    <div>
                      <p className="font-bold text-slate-800 text-sm">
                        {menu.name}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-400 uppercase">
                        {menu.category}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          handleUpdateStock(
                            menu.id,
                            Math.max(0, menu.stock - 5),
                          )
                        }
                        className="w-8 h-8 bg-white border border-slate-200 rounded-lg font-bold text-slate-600 hover:bg-slate-100 shadow-sm text-xs"
                      >
                        -5
                      </button>
                      <span className="w-10 text-center font-black text-slate-800 text-sm">
                        {menu.stock}
                      </span>
                      <button
                        onClick={() =>
                          handleUpdateStock(menu.id, menu.stock + 10)
                        }
                        className="w-8 h-8 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 shadow-sm text-xs"
                      >
                        +10
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <button
                onClick={() => setShowStockModal(false)}
                className="w-full bg-slate-900 text-white py-3.5 rounded-2xl font-bold hover:bg-slate-800 transition"
              >
                Selesai & Tutup
              </button>
            </div>
          </div>
        )}

        {/* MODAL TAMBAH MENU */}
        {showAddMenuModal && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-4 max-h-[95vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b pb-4">
                <h3 className="text-xl font-black">Tambah Menu Baru</h3>
                <button
                  onClick={() => setShowAddMenuModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 font-bold text-slate-500"
                >
                  ✕
                </button>
              </div>
              {formError && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm">
                  {formError}
                </div>
              )}
              <form onSubmit={handleAddMenuSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">
                    Nama Menu
                  </label>
                  <input
                    type="text"
                    required
                    value={newMenu.name}
                    onChange={(e) =>
                      setNewMenu({ ...newMenu, name: e.target.value })
                    }
                    placeholder="Misal: Matcha Latte"
                    className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase">
                      Kategori
                    </label>
                    <select
                      value={newMenu.category}
                      onChange={(e) =>
                        setNewMenu({ ...newMenu, category: e.target.value })
                      }
                      className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm bg-white focus:outline-none focus:border-blue-500"
                    >
                      <option value="Coffee">Coffee</option>
                      <option value="Non Coffee">Non Coffee</option>
                      <option value="Pastries">Pastries</option>
                      <option value="Food">Food</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase">
                      Stok Awal
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={newMenu.stock}
                      onChange={(e) =>
                        setNewMenu({
                          ...newMenu,
                          stock: parseInt(e.target.value) || 0,
                        })
                      }
                      className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase">
                      Harga Jual (Rp)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={newMenu.price || ""}
                      onChange={(e) =>
                        setNewMenu({
                          ...newMenu,
                          price: parseInt(e.target.value) || 0,
                        })
                      }
                      placeholder="25000"
                      className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase">
                      Harga Pokok / HPP (Rp)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={newMenu.cost || ""}
                      onChange={(e) =>
                        setNewMenu({
                          ...newMenu,
                          cost: parseInt(e.target.value) || 0,
                        })
                      }
                      placeholder="9000"
                      className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
                <p
                  className={`text-xs font-semibold ${newMenu.cost > newMenu.price ? "text-red-600" : "text-emerald-600"}`}
                >
                  {marginHint(newMenu.price, newMenu.cost)}
                </p>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">
                    URL Gambar (Opsional)
                  </label>
                  <input
                    type="text"
                    value={newMenu.image}
                    onChange={(e) =>
                      setNewMenu({ ...newMenu, image: e.target.value })
                    }
                    placeholder="https://..."
                    className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddMenuModal(false)}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-3.5 rounded-2xl font-bold text-sm"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-2xl font-bold shadow-lg text-sm disabled:opacity-60"
                  >
                    {isSubmitting ? "Menyimpan..." : "Simpan Menu"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* ================= TAMPILAN CETAK (hanya muncul saat print) ================= */}
      {report && (
        <div className="hidden print:block bg-white text-black text-[11px] leading-relaxed">
          <div className="text-center border-b-2 border-black pb-3 mb-4">
            <h1 className="text-xl font-bold tracking-wide">CAFÉGO</h1>
            <p className="text-sm font-semibold">
              LAPORAN PENJUALAN {GROUP_LABEL[groupBy].toUpperCase()}
            </p>
            <p>
              Periode: {fmtDate(report.date_from)} s/d {fmtDate(report.date_to)}
            </p>
            <p className="text-[10px] text-gray-600">
              Dicetak pada {new Date().toLocaleString("id-ID")}
            </p>
          </div>

          <h2 className="font-bold text-sm mb-1">Ringkasan</h2>
          <table className="w-full mb-5 border-collapse">
            <tbody>
              {[
                ["Jumlah pesanan terbayar", String(report.totals.orders)],
                ["Total omset", formatRp(report.totals.revenue)],
                ["Total harga pokok (HPP)", formatRp(report.totals.cogs)],
                ["Laba kotor", formatRp(report.totals.gross_profit)],
                ["Margin laba kotor", `${report.totals.margin}%`],
              ].map(([k, v]) => (
                <tr key={k}>
                  <td className="border border-black px-2 py-1 w-1/2">{k}</td>
                  <td className="border border-black px-2 py-1 text-right font-semibold">
                    {v}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2 className="font-bold text-sm mb-1">
            Rincian per{" "}
            {groupBy === "day"
              ? "Hari"
              : groupBy === "week"
                ? "Minggu"
                : "Bulan"}
          </h2>
          <table className="w-full mb-5 border-collapse">
            <thead>
              <tr className="bg-gray-200">
                <th className="border border-black px-2 py-1 text-left">
                  Periode
                </th>
                <th className="border border-black px-2 py-1 text-right">
                  Pesanan
                </th>
                <th className="border border-black px-2 py-1 text-right">
                  Omset
                </th>
                <th className="border border-black px-2 py-1 text-right">
                  HPP
                </th>
                <th className="border border-black px-2 py-1 text-right">
                  Laba Kotor
                </th>
                <th className="border border-black px-2 py-1 text-right">
                  Margin
                </th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((r) => (
                <tr key={r.key}>
                  <td className="border border-black px-2 py-1">
                    {rowLabel(r, groupBy)}
                  </td>
                  <td className="border border-black px-2 py-1 text-right">
                    {r.orders}
                  </td>
                  <td className="border border-black px-2 py-1 text-right">
                    {formatRp(r.revenue)}
                  </td>
                  <td className="border border-black px-2 py-1 text-right">
                    {formatRp(r.cogs)}
                  </td>
                  <td className="border border-black px-2 py-1 text-right">
                    {formatRp(r.gross_profit)}
                  </td>
                  <td className="border border-black px-2 py-1 text-right">
                    {r.margin}%
                  </td>
                </tr>
              ))}
              <tr className="font-bold bg-gray-100">
                <td className="border border-black px-2 py-1">TOTAL</td>
                <td className="border border-black px-2 py-1 text-right">
                  {report.totals.orders}
                </td>
                <td className="border border-black px-2 py-1 text-right">
                  {formatRp(report.totals.revenue)}
                </td>
                <td className="border border-black px-2 py-1 text-right">
                  {formatRp(report.totals.cogs)}
                </td>
                <td className="border border-black px-2 py-1 text-right">
                  {formatRp(report.totals.gross_profit)}
                </td>
                <td className="border border-black px-2 py-1 text-right">
                  {report.totals.margin}%
                </td>
              </tr>
            </tbody>
          </table>

          <h2 className="font-bold text-sm mb-1">Rincian Penjualan per Menu</h2>
          <table className="w-full mb-8 border-collapse">
            <thead>
              <tr className="bg-gray-200">
                <th className="border border-black px-2 py-1 text-left">
                  Menu
                </th>
                <th className="border border-black px-2 py-1 text-right">
                  Terjual
                </th>
                <th className="border border-black px-2 py-1 text-right">
                  Omset
                </th>
                <th className="border border-black px-2 py-1 text-right">
                  HPP
                </th>
                <th className="border border-black px-2 py-1 text-right">
                  Laba Kotor
                </th>
              </tr>
            </thead>
            <tbody>
              {report.menus.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="border border-black px-2 py-2 text-center"
                  >
                    Belum ada penjualan pada periode ini
                  </td>
                </tr>
              ) : (
                report.menus.map((m) => (
                  <tr key={m.menu_id}>
                    <td className="border border-black px-2 py-1">{m.name}</td>
                    <td className="border border-black px-2 py-1 text-right">
                      {m.quantity}
                    </td>
                    <td className="border border-black px-2 py-1 text-right">
                      {formatRp(m.revenue)}
                    </td>
                    <td className="border border-black px-2 py-1 text-right">
                      {formatRp(m.cogs)}
                    </td>
                    <td className="border border-black px-2 py-1 text-right">
                      {formatRp(m.gross_profit)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <p className="text-[10px] text-gray-600 mb-10">
            Keterangan: laba kotor = omset − harga pokok (HPP) barang yang
            terjual. Hanya pesanan yang sudah dibayar yang dihitung.
          </p>

          <div className="flex justify-end">
            <div className="text-center w-56">
              <p>Mengetahui,</p>
              <p className="font-semibold">Owner CaféGo</p>
              <div className="h-16"></div>
              <p className="border-t border-black pt-1">
                ( ............................ )
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

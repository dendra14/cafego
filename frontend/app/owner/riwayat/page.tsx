"use client";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAuthGuard } from "@/lib/useAuthGuard";
import OwnerHeader from "../OwnerHeader";

interface OrderItem {
  menu_id: string;
  name: string;
  price: number;
  quantity: number;
  subtotal: number;
}

interface Order {
  id: string;
  order_code: string;
  customer_name: string;
  table_number: string;
  notes?: string;
  items: OrderItem[];
  total_amount: number;
  status: string;
  created_at: string | null;
  paid_at: string | null;
  completed_at: string | null;
}

interface Meta {
  page: number;
  limit: number;
  total: number;
  last_page: number;
}

const STATUS: Record<string, { label: string; cls: string }> = {
  menunggu_pembayaran: { label: "Menunggu Bayar", cls: "bg-amber-100 text-amber-700" },
  dibayar: { label: "Dibayar", cls: "bg-blue-100 text-blue-700" },
  diproses: { label: "Diproses", cls: "bg-indigo-100 text-indigo-700" },
  selesai: { label: "Selesai", cls: "bg-emerald-100 text-emerald-700" },
  kedaluwarsa: { label: "Kedaluwarsa", cls: "bg-slate-200 text-slate-600" },
  dibatalkan: { label: "Dibatalkan", cls: "bg-red-100 text-red-700" },
};

const formatRp = (n: number) => "Rp " + n.toLocaleString("id-ID");
const formatDateTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";

// FR-017: Riwayat seluruh pesanan dengan filter tanggal & status, pencarian, dan pagination
export default function RiwayatPesananPage() {
  const ready = useAuthGuard(["owner"]);

  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [result, setResult] = useState<{
    query: string;
    orders: Order[];
    meta: Meta | null;
    error: string;
  } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const query = useMemo(() => {
    const q = new URLSearchParams({ page: String(page), limit: "15" });
    if (status) q.set("status", status);
    if (dateFrom) q.set("date_from", dateFrom);
    if (dateTo) q.set("date_to", dateTo);
    if (search) q.set("search", search);
    return q.toString();
  }, [page, status, dateFrom, dateTo, search]);

  // Data dimuat ulang setiap query berubah; respons lama yang terlambat diabaikan
  useEffect(() => {
    if (!ready) return;
    let ignore = false;
    api<{ data: Order[]; meta: Meta }>(`/orders?${query}`, { auth: true })
      .then((res) => {
        if (!ignore) setResult({ query, orders: res.data, meta: res.meta, error: "" });
      })
      .catch((err: unknown) => {
        if (!ignore)
          setResult((prev) => ({
            query,
            orders: prev?.orders ?? [],
            meta: prev?.meta ?? null,
            error: (err as Error).message || "Gagal memuat riwayat pesanan.",
          }));
      });
    return () => {
      ignore = true;
    };
  }, [ready, query]);

  const loading = result?.query !== query;
  const orders = result?.orders ?? [];
  const meta = result?.meta ?? null;
  const error = result?.error ?? "";

  // Setiap filter berubah, kembali ke halaman 1
  const applyFilter = (fn: () => void) => {
    fn();
    setPage(1);
  };

  const resetFilter = () => {
    setStatus("");
    setDateFrom("");
    setDateTo("");
    setSearchInput("");
    setSearch("");
    setPage(1);
  };

  if (!ready) return null;

  const inputClass =
    "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-cafe-accent focus:outline-none";

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
      <OwnerHeader subtitle="Riwayat Pesanan" />

      <main className="max-w-7xl mx-auto p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-black">Riwayat Pesanan</h2>
          <p className="text-sm text-slate-500">
            Semua pesanan, terbaru di atas. Klik baris untuk melihat rincian item.
          </p>
        </div>

        {/* Filter */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyFilter(() => setSearch(searchInput.trim()));
          }}
          className="bg-white rounded-2xl sm:rounded-3xl border border-slate-100 shadow-sm p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <label className="text-xs font-bold text-slate-500 space-y-1 col-span-2">
            <span>Cari kode pesanan / nama pelanggan</span>
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="CG-2026... atau nama"
              maxLength={100}
              className={`${inputClass} w-full`}
            />
          </label>
          <label className="text-xs font-bold text-slate-500 space-y-1 col-span-2 lg:col-span-1">
            <span>Status</span>
            <select
              value={status}
              onChange={(e) => applyFilter(() => setStatus(e.target.value))}
              className={`${inputClass} w-full`}
            >
              <option value="">Semua status</option>
              {Object.entries(STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-500 space-y-1">
            <span>Dari tanggal</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => applyFilter(() => setDateFrom(e.target.value))}
              className={`${inputClass} w-full`}
            />
          </label>
          <label className="text-xs font-bold text-slate-500 space-y-1">
            <span>Sampai tanggal</span>
            <input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => applyFilter(() => setDateTo(e.target.value))}
              className={`${inputClass} w-full`}
            />
          </label>
          <div className="flex gap-2 col-span-2 lg:col-span-5 justify-end">
            <button
              type="button"
              onClick={resetFilter}
              className="rounded-xl px-4 py-2 text-sm font-bold text-slate-500 hover:bg-slate-100"
            >
              Reset
            </button>
            <button
              type="submit"
              className="rounded-xl bg-cafe-text px-5 py-2 text-sm font-bold text-white hover:bg-cafe-accent"
            >
              Cari
            </button>
          </div>
        </form>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Tabel */}
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3 sm:px-5 py-3">Kode</th>
                  <th className="px-3 sm:px-5 py-3">Waktu Pesan</th>
                  <th className="px-3 sm:px-5 py-3">Pelanggan</th>
                  <th className="px-3 sm:px-5 py-3">Meja</th>
                  <th className="px-3 sm:px-5 py-3 text-right">Total</th>
                  <th className="px-3 sm:px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-slate-400 animate-pulse">
                      Memuat riwayat...
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-slate-400">
                      Tidak ada pesanan yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  orders.flatMap((o) => {
                    const st = STATUS[o.status] ?? { label: o.status, cls: "bg-slate-100" };
                    const open = openId === o.id;
                    const rows = [
                      <tr
                        key={o.id}
                        onClick={() => setOpenId(open ? null : o.id)}
                        className={`border-t border-slate-100 cursor-pointer hover:bg-slate-50 ${open ? "bg-slate-50" : ""}`}
                      >
                        <td className="px-3 sm:px-5 py-3 font-bold whitespace-nowrap">{o.order_code}</td>
                        <td className="px-3 sm:px-5 py-3 whitespace-nowrap text-slate-500">
                          {formatDateTime(o.created_at)}
                        </td>
                        <td className="px-3 sm:px-5 py-3">{o.customer_name}</td>
                        <td className="px-3 sm:px-5 py-3">{o.table_number}</td>
                        <td className="px-3 sm:px-5 py-3 text-right font-bold whitespace-nowrap">
                          {formatRp(o.total_amount)}
                        </td>
                        <td className="px-3 sm:px-5 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                      </tr>,
                    ];
                    if (open) {
                      rows.push(
                        <tr key={o.id + "-detail"} className="bg-slate-50">
                          <td colSpan={6} className="px-5 pb-4">
                            <div className="rounded-2xl bg-white border border-slate-100 p-4 space-y-1">
                              {o.items.map((it) => (
                                <div key={it.menu_id} className="flex justify-between">
                                  <span>
                                    {it.quantity}x {it.name}{" "}
                                    <span className="text-slate-400">@ {formatRp(it.price)}</span>
                                  </span>
                                  <span className="font-semibold">{formatRp(it.subtotal)}</span>
                                </div>
                              ))}
                              {o.notes && (
                                <p className="pt-2 text-slate-500">Catatan: {o.notes}</p>
                              )}
                              <p className="pt-2 text-xs text-slate-400">
                                Dibayar: {formatDateTime(o.paid_at)} · Selesai:{" "}
                                {formatDateTime(o.completed_at)}
                              </p>
                            </div>
                          </td>
                        </tr>,
                      );
                    }
                    return rows;
                  })
                )}
              </tbody>
            </table>
          </div>

          {meta && meta.total > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-slate-100 px-4 sm:px-5 py-3 text-sm">
              <span className="text-slate-500 text-xs sm:text-sm">
                {meta.total} pesanan · halaman {meta.page} dari {meta.last_page}
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40"
                >
                  ‹ Sebelumnya
                </button>
                <button
                  disabled={page >= meta.last_page || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40"
                >
                  Berikutnya ›
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

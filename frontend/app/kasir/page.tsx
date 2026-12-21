"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { api, logout } from "@/lib/api";
import { useAuthGuard } from "@/lib/useAuthGuard";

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
  total_amount: number;
  status: string;
  created_at: string;
  items: OrderItem[];
}

export default function KasirPOS() {
  const ready = useAuthGuard(["kasir", "owner"]);
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const fetchOrders = useCallback(async () => {
    if (isFetching) return;
    setIsFetching(true);
    try {
      const res = await api("/orders", { auth: true });
      const data: Order[] = res.data || [];
      setOrders(data);
      setErrorMsg("");

      // Deselect pesanan jika sudah tidak ada di antrean
      setSelectedOrder((prev) =>
        prev && !data.find((o) => o.id === prev.id) ? null : prev,
      );
    } catch (err: any) {
      setErrorMsg("Gagal memuat antrean. Pastikan backend berjalan.");
    } finally {
      setIsFetching(false);
      setIsLoading(false);
    }
  }, [isFetching]);

  useEffect(() => {
    if (!ready) return;
    fetchOrders();
    const interval = setInterval(fetchOrders, 10000);
    return () => clearInterval(interval);
  }, [ready]);

  const handleUpdateStatus = async (
    order: Order,
    newStatus: "diproses" | "selesai",
  ) => {
    if (isSubmitting) return;

    const label = newStatus === "diproses" ? "mulai proses" : "selesaikan";
    if (!confirm(`Konfirmasi: ${label} pesanan ${order.order_code}?`)) return;

    setIsSubmitting(true);
    try {
      await api(`/orders/${order.id}/status`, {
        method: "PATCH",
        auth: true,
        body: JSON.stringify({ status: newStatus }),
      });

      // Kalau selesai, hapus dari antrean kasir
      if (newStatus === "selesai") {
        setOrders((prev) => prev.filter((o) => o.id !== order.id));
        if (selectedOrder?.id === order.id) setSelectedOrder(null);
      } else {
        // Refresh supaya status terbaru terbaca
        await fetchOrders();
        // Update selected order dengan status baru
        setSelectedOrder((prev) =>
          prev?.id === order.id ? { ...prev, status: newStatus } : prev,
        );
      }
    } catch (err: any) {
      alert(err.message || "Gagal mengubah status pesanan.");
      await fetchOrders();
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatRp = (num: number) => "Rp " + num.toLocaleString("id-ID");

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const statusLabel: Record<string, { text: string; color: string }> = {
    dibayar: {
      text: "Menunggu Proses",
      color: "bg-yellow-100 text-yellow-700",
    },
    diproses: { text: "Sedang Diproses", color: "bg-blue-100 text-blue-700" },
  };

  if (!ready) return null;

  return (
    <div className="min-h-screen bg-gray-100 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-4 sm:px-6 py-3 flex justify-between items-center gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 bg-[#3e2723] rounded-xl flex items-center justify-center text-white text-lg">
            ☕
          </div>
          <div>
            <h1 className="font-bold text-gray-800 text-lg leading-none">
              CafeGo
            </h1>
            <p className="text-xs text-gray-500">Panel Kasir</p>
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            onClick={() => router.push("/")}
            className="text-xs sm:text-sm px-3 sm:px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium"
          >
            <span className="hidden sm:inline">Lihat Menu </span>Customer
          </button>
          <button
            onClick={logout}
            className="text-xs sm:text-sm px-3 sm:px-4 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-medium"
          >
            Keluar
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto p-3 sm:p-6 flex flex-col md:flex-row gap-4 md:gap-6 h-[calc(100dvh-61px)]">
        {/* PANEL KIRI: Daftar Antrean */}
        <div
          className={`${selectedOrder ? "hidden md:flex" : "flex"} md:w-80 lg:w-96 md:shrink-0 flex-1 md:flex-none min-h-0 bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden flex-col`}
        >
          <div className="p-4 sm:p-5 border-b border-gray-100 flex justify-between items-center gap-2">
            <h2 className="text-lg font-bold text-gray-800">Antrean Masuk</h2>
            <span className="bg-orange-100 text-orange-600 px-3 py-1 rounded-full text-sm font-bold whitespace-nowrap">
              {orders.length} Aktif
            </span>
          </div>

          {errorMsg && (
            <div className="mx-4 mt-3 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
            {isLoading ? (
              <p className="text-center text-gray-400 mt-10 animate-pulse">
                Menghubungkan ke dapur...
              </p>
            ) : orders.length === 0 ? (
              <div className="text-center mt-10 text-gray-400 font-medium">
                <p className="text-3xl mb-2">🎉</p>
                <p>Belum ada pesanan</p>
              </div>
            ) : (
              orders.map((order) => {
                const sl = statusLabel[order.status] || {
                  text: order.status,
                  color: "bg-gray-100 text-gray-600",
                };
                return (
                  <div
                    key={order.id}
                    onClick={() => setSelectedOrder(order)}
                    className={`p-4 rounded-2xl cursor-pointer transition-all border-2 ${
                      selectedOrder?.id === order.id
                        ? "border-orange-500 bg-orange-50 shadow-md"
                        : "border-transparent bg-gray-50 hover:bg-gray-100"
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <div className="min-w-0">
                        <h3 className="font-black text-gray-800 truncate">
                          {order.customer_name || "Tanpa Nama"}
                        </h3>
                        <p className="text-xs text-gray-500 font-medium">
                          Meja {order.table_number} ·{" "}
                          {formatTime(order.created_at)}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-1 rounded-lg whitespace-nowrap ${sl.color}`}
                      >
                        {sl.text}
                      </span>
                    </div>
                    <div className="flex justify-between items-center mt-2 pt-2 border-t border-gray-200/60">
                      <span className="text-sm text-gray-500">
                        {order.items?.length || 0} item
                      </span>
                      <span className="text-sm font-bold text-gray-800">
                        {formatRp(order.total_amount)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* PANEL KANAN: Detail Pesanan */}
        <div
          className={`${selectedOrder ? "flex" : "hidden md:flex"} flex-1 min-h-0 min-w-0 bg-white rounded-3xl shadow-sm border border-gray-200 p-4 sm:p-6 lg:p-8 flex-col`}
        >
          {selectedOrder ? (
            <>
              <button
                onClick={() => setSelectedOrder(null)}
                className="md:hidden self-start mb-3 text-sm font-semibold text-gray-500 hover:text-gray-800"
              >
                ← Kembali ke antrean
              </button>
              <div className="border-b-2 border-dashed border-gray-200 pb-4 mb-4 sm:pb-6 sm:mb-6">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-3">
                  <div className="min-w-0">
                    <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-gray-800 break-words">
                      {selectedOrder.customer_name || "Tanpa Nama"}
                    </h2>
                    <div className="flex gap-2 mt-2 flex-wrap">
                      <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-lg text-sm font-bold">
                        Meja {selectedOrder.table_number}
                      </span>
                      <span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-lg text-sm font-bold">
                        {selectedOrder.order_code}
                      </span>
                      <span
                        className={`px-3 py-1 rounded-lg text-sm font-bold ${
                          statusLabel[selectedOrder.status]?.color ||
                          "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {statusLabel[selectedOrder.status]?.text ||
                          selectedOrder.status}
                      </span>
                    </div>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <p className="text-sm text-gray-500 font-medium mb-1">
                      Total Tagihan
                    </p>
                    <p className="text-2xl sm:text-3xl font-black text-orange-600">
                      {formatRp(selectedOrder.total_amount)}
                    </p>
                  </div>
                </div>
                {selectedOrder.notes && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <span className="font-bold">Catatan:</span> {selectedOrder.notes}
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto space-y-3">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                  Rincian Pesanan
                </p>
                {selectedOrder.items?.map((item, index) => (
                  <div
                    key={index}
                    className="flex justify-between items-center gap-3 bg-gray-50 p-3 sm:p-4 rounded-xl"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="bg-gray-200 text-gray-700 font-black w-9 h-9 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center shrink-0">
                        {item.quantity}x
                      </span>
                      <span className="text-base sm:text-lg font-bold text-gray-800 truncate">
                        {item.name || "Menu tidak diketahui"}
                      </span>
                    </div>
                    <span className="font-bold text-gray-600 whitespace-nowrap">
                      {formatRp(item.subtotal)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Tombol aksi sesuai status */}
              <div className="pt-4 sm:pt-6 mt-4 border-t border-gray-100 flex gap-3">
                {selectedOrder.status === "dibayar" && (
                  <button
                    onClick={() =>
                      handleUpdateStatus(selectedOrder, "diproses")
                    }
                    disabled={isSubmitting}
                    className={`flex-1 text-base sm:text-lg font-black py-3 sm:py-4 rounded-2xl shadow-lg transition-all active:scale-95 ${
                      isSubmitting
                        ? "bg-gray-300 text-gray-400 cursor-not-allowed"
                        : "bg-blue-500 hover:bg-blue-600 text-white"
                    }`}
                  >
                    {isSubmitting ? "MEMPROSES..." : "MULAI PROSES"}
                  </button>
                )}
                {selectedOrder.status === "diproses" && (
                  <button
                    onClick={() => handleUpdateStatus(selectedOrder, "selesai")}
                    disabled={isSubmitting}
                    className={`flex-1 text-base sm:text-lg font-black py-3 sm:py-4 rounded-2xl shadow-lg transition-all active:scale-95 ${
                      isSubmitting
                        ? "bg-gray-300 text-gray-400 cursor-not-allowed"
                        : "bg-green-500 hover:bg-green-600 text-white"
                    }`}
                  >
                    {isSubmitting
                      ? "MEMPROSES..."
                      : `SELESAI (MEJA ${selectedOrder.table_number})`}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-gray-300">
              <svg
                className="w-24 h-24 mb-4 opacity-50"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.5"
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                />
              </svg>
              <h2 className="text-2xl font-bold text-gray-400">
                Pilih Pesanan
              </h2>
              <p className="mt-2 text-gray-400">
                Klik kartu antrean untuk melihat rincian.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

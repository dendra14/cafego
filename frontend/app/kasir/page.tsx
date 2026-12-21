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
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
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
        <div className="flex gap-2">
          <button
            onClick={() => router.push("/")}
            className="text-sm px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium"
          >
            Lihat Menu Customer
          </button>
          <button
            onClick={logout}
            className="text-sm px-4 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-medium"
          >
            Keluar
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto p-6 flex gap-6 h-[calc(100vh-73px)]">
        {/* PANEL KIRI: Daftar Antrean */}
        <div className="w-1/3 bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
          <div className="p-5 border-b border-gray-100 flex justify-between items-center">
            <h2 className="text-lg font-bold text-gray-800">Antrean Masuk</h2>
            <span className="bg-orange-100 text-orange-600 px-3 py-1 rounded-full text-sm font-bold">
              {orders.length} Aktif
            </span>
          </div>

          {errorMsg && (
            <div className="mx-4 mt-3 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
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
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h3 className="font-black text-gray-800 truncate w-32">
                          {order.customer_name || "Tanpa Nama"}
                        </h3>
                        <p className="text-xs text-gray-500 font-medium">
                          Meja {order.table_number} ·{" "}
                          {formatTime(order.created_at)}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-1 rounded-lg ${sl.color}`}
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
        <div className="w-2/3 bg-white rounded-3xl shadow-sm border border-gray-200 p-8 flex flex-col">
          {selectedOrder ? (
            <>
              <div className="border-b-2 border-dashed border-gray-200 pb-6 mb-6">
                <div className="flex justify-between items-start">
                  <div>
                    <h2 className="text-4xl font-black text-gray-800">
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
                  <div className="text-right">
                    <p className="text-sm text-gray-500 font-medium mb-1">
                      Total Tagihan
                    </p>
                    <p className="text-3xl font-black text-orange-600">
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
                    className="flex justify-between items-center bg-gray-50 p-4 rounded-xl"
                  >
                    <div className="flex items-center gap-3">
                      <span className="bg-gray-200 text-gray-700 font-black w-10 h-10 rounded-lg flex items-center justify-center">
                        {item.quantity}x
                      </span>
                      <span className="text-lg font-bold text-gray-800">
                        {item.name || "Menu tidak diketahui"}
                      </span>
                    </div>
                    <span className="font-bold text-gray-600">
                      {formatRp(item.subtotal)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Tombol aksi sesuai status */}
              <div className="pt-6 mt-4 border-t border-gray-100 flex gap-3">
                {selectedOrder.status === "dibayar" && (
                  <button
                    onClick={() =>
                      handleUpdateStatus(selectedOrder, "diproses")
                    }
                    disabled={isSubmitting}
                    className={`flex-1 text-lg font-black py-4 rounded-2xl shadow-lg transition-all active:scale-95 ${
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
                    className={`flex-1 text-lg font-black py-4 rounded-2xl shadow-lg transition-all active:scale-95 ${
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

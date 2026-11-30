"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";

const STEPS = [
  { key: "dibayar", label: "Dibayar" },
  { key: "diproses", label: "Diproses" },
  { key: "selesai", label: "Selesai" },
];

export default function OrderTrackingPage() {
  const { kode } = useParams<{ kode: string }>();
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const o = await api(`/orders/${kode}`);
        if (active) {
          setOrder(o);
          setError("");
        }
      } catch (e: any) {
        if (active)
          setError(
            e.status === 404
              ? "Pesanan tidak ditemukan."
              : "Gagal memuat pesanan.",
          );
      }
    };
    load();
    const t = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [kode]);

  const rp = (n: number) => "Rp " + n.toLocaleString("id-ID");
  const stepIndex = order ? STEPS.findIndex((s) => s.key === order.status) : -1;

  return (
    <div className="min-h-screen bg-[#fbf7f3] text-[#3e2723] p-4 flex justify-center">
      <div className="w-full max-w-md space-y-4 pt-8">
        <Link href="/" className="text-sm text-[#a77b5a] font-semibold">
          ← Kembali ke menu
        </Link>
        <h1 className="font-serif font-bold text-2xl">Status Pesanan</h1>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm">
            {error}
          </div>
        )}
        {!order && !error && <p className="text-gray-500">Memuat...</p>}

        {order && (
          <div className="bg-white rounded-2xl shadow p-5 space-y-4">
            <div className="flex justify-between text-sm">
              <span className="font-bold">{order.order_code}</span>
              <span className="text-gray-500">Meja {order.table_number}</span>
            </div>

            {stepIndex >= 0 ? (
              <div className="flex justify-between">
                {STEPS.map((s, i) => (
                  <div key={s.key} className="flex-1 text-center">
                    <div
                      className={`mx-auto w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${i <= stepIndex ? "bg-green-600 text-white" : "bg-gray-200 text-gray-500"}`}
                    >
                      {i + 1}
                    </div>
                    <p
                      className={`text-xs mt-1 ${i <= stepIndex ? "font-bold" : "text-gray-400"}`}
                    >
                      {s.label}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm font-semibold capitalize">
                {order.status.replace("_", " ")}
              </p>
            )}

            <div className="border-t pt-3 space-y-1 text-sm">
              {order.items.map((it: any) => (
                <div key={it.menu_id} className="flex justify-between">
                  <span>
                    {it.quantity}x {it.name}
                  </span>
                  <span>{rp(it.subtotal)}</span>
                </div>
              ))}
              <div className="flex justify-between font-bold pt-2 border-t">
                <span>Total</span>
                <span>{rp(order.total_amount)}</span>
              </div>
            </div>
            <p className="text-xs text-gray-400">
              Status diperbarui otomatis setiap 5 detik.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

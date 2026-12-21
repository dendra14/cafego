"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

// FR-006: Admin meminta tautan reset password melalui email terdaftar
export default function LupaPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setSent(res.message);
    } catch (err: unknown) {
      const e2 = err as { status?: number; message?: string };
      if (e2.status === 429)
        setError("Terlalu banyak permintaan. Coba lagi sebentar lagi.");
      else if (e2.status === undefined)
        setError("Tidak bisa terhubung ke server.");
      else setError(e2.message || "Gagal mengirim permintaan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-linear-to-br from-amber-50 via-orange-100 to-amber-200 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-8 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-amber-800 text-3xl shadow-lg">
            🔑
          </div>
          <h1 className="text-2xl font-bold text-amber-900">Lupa Password</h1>
          <p className="mt-1 text-sm text-gray-500">
            Masukkan email akun Admin. Kami akan mengirim tautan untuk membuat
            password baru.
          </p>
        </div>

        {sent ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
              {sent} Periksa kotak masuk (dan folder spam). Tautan berlaku 60
              menit.
            </div>
            <Link
              href="/admin/login"
              className="block w-full rounded-lg bg-amber-800 p-3 text-center font-bold text-white hover:bg-amber-900"
            >
              Kembali ke Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {error && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              placeholder="nama@cafego.com"
              onChange={(e) => setEmail(e.target.value)}
              className="mb-6 w-full rounded-lg border border-gray-300 p-3 text-gray-900 placeholder-gray-400 focus:border-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-600/40"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-amber-800 p-3 font-bold text-white shadow-md transition hover:bg-amber-900 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Mengirim..." : "Kirim Tautan Reset"}
            </button>
            <Link
              href="/admin/login"
              className="mt-4 block text-center text-sm font-medium text-amber-800 hover:underline"
            >
              ← Kembali ke Login
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}

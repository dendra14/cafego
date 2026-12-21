"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";

export default function AdminLoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      localStorage.setItem("token", data.token);
      localStorage.setItem("role", data.user.role);
      router.push(data.user.role === "owner" ? "/owner" : "/kasir");
    } catch (e: unknown) {
      const err = e as { status?: number; message: string };
      if (err.status === 429)
        setError("Terlalu banyak percobaan. Coba lagi sebentar lagi.");
      else if (err.status === undefined)
        setError(
          "Tidak bisa terhubung ke server. Pastikan Laravel sedang berjalan.",
        );
      else setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-amber-50 via-orange-100 to-amber-200 p-4">
      <form
        onSubmit={handleLogin}
        autoComplete="off"
        className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-8 shadow-2xl"
      >
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-amber-800 text-3xl shadow-lg">
            ☕
          </div>
          <h1 className="text-3xl font-bold text-amber-900">CafeGo</h1>
          <p className="mt-1 text-sm text-gray-500">Masuk untuk melanjutkan</p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <label className="mb-1 block text-sm font-medium text-gray-700">
          Username
        </label>
        <input
          type="text"
          required
          value={username}
          autoComplete="off"
          placeholder="owner01"
          className="mb-4 w-full rounded-lg border border-gray-300 p-3 text-gray-900 placeholder-gray-400 focus:border-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-600/40"
          onChange={(e) => setUsername(e.target.value)}
        />

        <label className="mb-1 block text-sm font-medium text-gray-700">
          Password
        </label>
        <div className="relative mb-6">
          <input
            type={showPassword ? "text" : "password"}
            required
            value={password}
            autoComplete="new-password"
            placeholder="Masukkan password"
            className="w-full rounded-lg border border-gray-300 p-3 pr-20 text-gray-900 placeholder-gray-400 focus:border-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-600/40"
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-500 hover:text-amber-800"
          >
            {showPassword ? "Sembunyikan" : "Lihat"}
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-amber-800 p-3 font-bold text-white shadow-md transition hover:bg-amber-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Memproses..." : "Masuk"}
        </button>

        <Link
          href="/admin/lupa-password"
          className="mt-4 block text-center text-sm font-medium text-amber-800 hover:underline"
        >
          Lupa password?
        </Link>
      </form>
    </div>
  );
}

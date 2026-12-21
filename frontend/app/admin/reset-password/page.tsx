"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";

// FR-006: Admin menetapkan password baru dari tautan email (?token=...&email=...)
function ResetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const email = params.get("email") || "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  if (!token || !email) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Tautan reset tidak lengkap. Buka tautan langsung dari email, atau minta
          tautan baru.
        </div>
        <Link
          href="/admin/lupa-password"
          className="block w-full rounded-lg bg-amber-800 p-3 text-center font-bold text-white hover:bg-amber-900"
        >
          Minta Tautan Baru
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) return setError("Password minimal 6 karakter.");
    if (password !== confirm) return setError("Konfirmasi password tidak sama.");

    setLoading(true);
    try {
      await api("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          email,
          token,
          password,
          password_confirmation: confirm,
        }),
      });
      setDone(true);
      setTimeout(() => router.push("/admin/login"), 2500);
    } catch (err: unknown) {
      const e2 = err as { status?: number; message?: string };
      setError(
        e2.status === undefined
          ? "Tidak bisa terhubung ke server."
          : e2.message || "Gagal mengubah password.",
      );
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
        Password berhasil diubah. Mengarahkan ke halaman login...
      </div>
    );
  }

  const inputClass =
    "mb-4 w-full rounded-lg border border-gray-300 p-3 text-gray-900 placeholder-gray-400 focus:border-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-600/40";

  return (
    <form onSubmit={handleSubmit}>
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
          {error.toLowerCase().includes("token") && (
            <Link
              href="/admin/lupa-password"
              className="mt-2 block font-semibold underline"
            >
              Minta tautan baru
            </Link>
          )}
        </div>
      )}
      <p className="mb-4 text-sm text-gray-600">
        Akun: <b>{email}</b>
      </p>
      <label className="mb-1 block text-sm font-medium text-gray-700">
        Password baru
      </label>
      <input
        type="password"
        required
        minLength={6}
        value={password}
        autoComplete="new-password"
        onChange={(e) => setPassword(e.target.value)}
        className={inputClass}
      />
      <label className="mb-1 block text-sm font-medium text-gray-700">
        Ulangi password baru
      </label>
      <input
        type="password"
        required
        minLength={6}
        value={confirm}
        autoComplete="new-password"
        onChange={(e) => setConfirm(e.target.value)}
        className={inputClass}
      />
      <button
        type="submit"
        disabled={loading}
        className="mt-2 w-full rounded-lg bg-amber-800 p-3 font-bold text-white shadow-md transition hover:bg-amber-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Menyimpan..." : "Simpan Password Baru"}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-linear-to-br from-amber-50 via-orange-100 to-amber-200 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-8 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-amber-800 text-3xl shadow-lg">
            🔒
          </div>
          <h1 className="text-2xl font-bold text-amber-900">
            Buat Password Baru
          </h1>
        </div>
        <Suspense fallback={<p className="text-center text-gray-400">Memuat...</p>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}

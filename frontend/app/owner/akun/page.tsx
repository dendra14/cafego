"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuthGuard } from "@/lib/useAuthGuard";
import OwnerHeader from "../OwnerHeader";

interface AdminUser {
  id: string;
  name: string;
  username: string;
  email: string;
  role: "owner" | "kasir";
  is_active: boolean;
  last_login_at: string | null;
}

const EMPTY_FORM = {
  name: "",
  username: "",
  email: "",
  password: "",
  role: "kasir" as "owner" | "kasir",
};

// FR-005: Owner mendaftarkan akun Admin baru serta mengaktifkan/menonaktifkan akun
export default function KelolaAkunPage() {
  const ready = useAuthGuard(["owner"]);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [myId, setMyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [formOk, setFormOk] = useState("");
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  // Muat daftar akun (dan id akun sendiri); dipicu ulang lewat reloadKey
  useEffect(() => {
    if (!ready) return;
    let ignore = false;
    Promise.all([
      api<{ data: AdminUser[] }>("/users", { auth: true }),
      api<{ id: string }>("/auth/me", { auth: true }),
    ])
      .then(([res, me]) => {
        if (ignore) return;
        setUsers(res.data);
        setMyId(me.id);
        setError("");
      })
      .catch((err: unknown) => {
        if (!ignore) setError((err as Error).message || "Gagal memuat daftar akun.");
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [ready, reloadKey]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setFormOk("");
    setSaving(true);
    try {
      await api("/auth/register", {
        method: "POST",
        auth: true,
        body: JSON.stringify({
          ...form,
          name: form.name.trim(),
          username: form.username.trim(),
          email: form.email.trim(),
        }),
      });
      setFormOk(`Akun ${form.username} berhasil dibuat.`);
      setForm(EMPTY_FORM);
      setReloadKey((k) => k + 1);
    } catch (err: unknown) {
      setFormError((err as Error).message || "Gagal membuat akun.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u: AdminUser) => {
    const action = u.is_active ? "Nonaktifkan" : "Aktifkan";
    if (!confirm(`${action} akun ${u.username}?`)) return;
    setTogglingId(u.id);
    try {
      await api(`/users/${u.id}/status`, {
        method: "PATCH",
        auth: true,
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      setUsers((prev) =>
        prev.map((x) => (x.id === u.id ? { ...x, is_active: !u.is_active } : x)),
      );
    } catch (err: unknown) {
      alert((err as Error).message || "Gagal mengubah status akun.");
    } finally {
      setTogglingId(null);
    }
  };

  if (!ready) return null;

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-cafe-accent focus:outline-none";

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
      <OwnerHeader subtitle="Kelola Akun Admin" />

      <main className="max-w-7xl mx-auto p-4 sm:p-6 md:p-8 grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 items-start">
        {/* Daftar akun */}
        <section className="lg:col-span-2 bg-white rounded-2xl sm:rounded-3xl border border-slate-100 shadow-sm p-4 sm:p-6">
          <h2 className="text-xl font-black mb-1">Akun Admin</h2>
          <p className="text-sm text-slate-500 mb-5">
            Akun nonaktif tidak bisa login dan langsung kehilangan akses.
          </p>

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <p className="text-slate-400 animate-pulse">Memuat akun...</p>
          ) : (
            <div className="space-y-3">
              {users.map((u) => (
                <div
                  key={u.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                    u.is_active ? "border-slate-100" : "border-slate-100 bg-slate-50 opacity-70"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold">
                      {u.name}{" "}
                      {u.id === myId && (
                        <span className="text-xs font-semibold text-slate-400">(Anda)</span>
                      )}
                    </p>
                    <p className="text-sm text-slate-500 truncate">
                      @{u.username} · {u.email}
                    </p>
                    <p className="text-xs text-slate-400">
                      Login terakhir:{" "}
                      {u.last_login_at
                        ? new Date(u.last_login_at).toLocaleString("id-ID")
                        : "belum pernah"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase ${
                        u.role === "owner" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {u.role}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                        u.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {u.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                    {u.id !== myId && (
                      <button
                        onClick={() => toggleActive(u)}
                        disabled={togglingId === u.id}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50 ${
                          u.is_active
                            ? "bg-red-50 text-red-600 hover:bg-red-100"
                            : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        {u.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Form registrasi */}
        <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-100 shadow-sm p-4 sm:p-6">
          <h2 className="text-xl font-black mb-4">Tambah Akun</h2>
          <form onSubmit={handleRegister} className="space-y-3">
            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {formError}
              </div>
            )}
            {formOk && (
              <div className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">
                {formOk}
              </div>
            )}
            <input
              required
              placeholder="Nama lengkap"
              maxLength={255}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClass}
            />
            <input
              required
              placeholder="Username (unik)"
              maxLength={100}
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className={inputClass}
            />
            <input
              required
              type="email"
              placeholder="Email (untuk reset password)"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={inputClass}
            />
            <input
              required
              type="password"
              minLength={6}
              placeholder="Password (min. 6 karakter)"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className={inputClass}
            />
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as "owner" | "kasir" })}
              className={inputClass}
            >
              <option value="kasir">Kasir</option>
              <option value="owner">Owner</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-cafe-text py-3 font-bold text-white hover:bg-cafe-accent disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : "Buat Akun"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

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
  created_at: string;
  items: { name: string; quantity: number; subtotal: number }[];
}

interface Summary {
  today_revenue: number;
  total_revenue: number;
  today_paid_orders: number;
  orders_by_status: Record<string, number>;
}

interface TopMenu {
  menu_id: string;
  name: string;
  quantity: number;
  revenue: number;
}

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=100&h=100&fit=crop";

export default function OwnerDashboard() {
  const ready = useAuthGuard(["owner"]);
  const router = useRouter();

  const [menus, setMenus] = useState<Menu[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [topMenus, setTopMenus] = useState<TopMenu[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // State Modal
  const [showStockModal, setShowStockModal] = useState(false);
  const [showAddMenuModal, setShowAddMenuModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  // State Form
  const [newMenu, setNewMenu] = useState({
    name: "",
    category: "Coffee",
    price: 0,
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
        api("/menus?limit=100"),
        api("/orders?limit=50", { auth: true }),
        api("/dashboard/summary", { auth: true }),
        api("/dashboard/topmenus?limit=5", { auth: true }),
      ]);

      setMenus(
        (resMenus.data || []).map((m: any) => ({
          ...m,
          image: m.image || DEFAULT_IMAGE,
        })),
      );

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

  useEffect(() => {
    if (!ready) return;
    document.title = "CafeGo - Owner Dashboard";
    fetchOwnerData();
    const interval = setInterval(fetchOwnerData, 30000);
    return () => clearInterval(interval);
  }, [ready, fetchOwnerData]);

  // Update stok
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

  // Tambah menu
  const handleAddMenuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!newMenu.name.trim() || newMenu.price <= 0) {
      setFormError("Isi nama menu dan harga dengan benar.");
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

  // Edit menu
  const handleEditMenuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMenu) return;
    setFormError("");
    setIsSubmitting(true);
    try {
      await api(`/menus/${editingMenu.id}`, {
        method: "PUT",
        auth: true,
        body: JSON.stringify(editingMenu),
      });
      setShowEditModal(false);
      setEditingMenu(null);
      await fetchOwnerData();
    } catch (err: any) {
      setFormError(err.message || "Gagal mengupdate menu.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Hapus (arsipkan) menu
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

  const formatRp = (num: number) => "Rp " + num.toLocaleString("id-ID");

  const totalStok = menus.reduce((sum, m) => sum + m.stock, 0);
  const menuMenipis = menus.filter((m) => m.stock <= 10).length;
  const activeOrders = orders.filter((o) =>
    ["dibayar", "diproses"].includes(o.status),
  );

  if (!ready) return null;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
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
          {/* Omset hari ini */}
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 hover:shadow-md transition">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Omset Hari Ini
            </p>
            <h2 className="text-3xl font-black text-emerald-600 mt-2">
              {isLoading ? "..." : formatRp(summary?.today_revenue ?? 0)}
            </h2>
            <p className="text-sm text-slate-500 mt-2">
              {summary?.today_paid_orders ?? 0} pesanan terbayar hari ini
            </p>
          </div>

          {/* Total omset */}
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 hover:shadow-md transition">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Total Omset
            </p>
            <h2 className="text-3xl font-black text-blue-600 mt-2">
              {isLoading ? "..." : formatRp(summary?.total_revenue ?? 0)}
            </h2>
            <p className="text-sm text-slate-500 mt-2">
              Dari semua pesanan yang dibayar
            </p>
          </div>

          {/* Stok */}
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

          {/* Tambah menu */}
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
              Buat menu baru untuk customer
            </p>
          </button>
        </div>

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
                    <div className="flex items-center gap-3">
                      <img
                        src={menu.image}
                        alt={menu.name}
                        className="w-12 h-12 rounded-xl object-cover bg-slate-100"
                      />
                      <div>
                        <p className="font-bold text-slate-800">{menu.name}</p>
                        <p className="text-xs font-bold text-slate-400 uppercase mt-0.5">
                          {menu.category} · {formatRp(menu.price)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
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
            {/* Menu terlaris */}
            <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-5 flex-1">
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

            {/* Antrean aktif */}
            <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-5 flex-1">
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

            {/* Ringkasan status */}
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
              <div className="grid grid-cols-2 gap-3">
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
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">
                    Harga (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    value={editingMenu.price}
                    onChange={(e) =>
                      setEditingMenu({
                        ...editingMenu,
                        price: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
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
                        handleUpdateStock(menu.id, Math.max(0, menu.stock - 5))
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
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-4">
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
                    Harga (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    value={newMenu.price || ""}
                    onChange={(e) =>
                      setNewMenu({
                        ...newMenu,
                        price: parseFloat(e.target.value) || 0,
                      })
                    }
                    placeholder="25000"
                    className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">
                    Stok Awal
                  </label>
                  <input
                    type="number"
                    required
                    value={newMenu.stock || ""}
                    onChange={(e) =>
                      setNewMenu({
                        ...newMenu,
                        stock: parseInt(e.target.value) || 0,
                      })
                    }
                    placeholder="20"
                    className="w-full mt-1 px-4 py-3 rounded-xl border border-slate-200 font-bold text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">
                    URL Gambar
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
  );
}

"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface Menu {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  description?: string;
  image?: string;
  badge?: string | null;
}

interface CartItem extends Menu {
  qty: number;
}

interface ActiveOrder {
  order_code: string;
  total_amount: number;
  status: string;
  payment?: {
    qr_url?: string;
    qr_string?: string;
    expires_at?: string;
  } | null;
}

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1510591509098-f4fdc6d0ff04?w=500&h=400&fit=crop";

export default function CustomerPage() {
  const router = useRouter();

  const [menus, setMenus] = useState<Menu[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [currentCategory, setCurrentCategory] = useState("All menu");
  const [searchTerm, setSearchTerm] = useState("");

  const [isCartOpen, setIsCartOpen] = useState(false);

  // State Input Pelanggan
  const [customerName, setCustomerName] = useState("");
  const [tableNumber, setTableNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");

  // State Loading, Error, & Pop-up QRIS
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [showQrisModal, setShowQrisModal] = useState(false);
  const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  // ---------- Muat data awal ----------
  useEffect(() => {
    fetchMenus();

    const savedCart = localStorage.getItem("cafego_cart");
    if (savedCart) {
      try {
        setCart(JSON.parse(savedCart));
      } catch {
        localStorage.removeItem("cafego_cart");
      }
    }

    // Pulihkan pesanan yang masih menunggu pembayaran (mis. setelah refresh)
    const savedCode = localStorage.getItem("cafego_active_order");
    if (savedCode) {
      api(`/orders/${savedCode}`)
        .then((o) => {
          if (o.status === "menunggu_pembayaran") {
            setActiveOrder({
              order_code: o.order_code,
              total_amount: o.total_amount,
              status: o.status,
              payment: o.payment,
            });
            setShowQrisModal(true);
          } else {
            localStorage.removeItem("cafego_active_order");
          }
        })
        .catch(() => localStorage.removeItem("cafego_active_order"));
    }
  }, []);

  useEffect(() => {
    if (cart.length > 0) {
      localStorage.setItem("cafego_cart", JSON.stringify(cart));
    } else {
      localStorage.removeItem("cafego_cart");
    }
  }, [cart]);

  const fetchMenus = async () => {
    setIsLoading(true);
    setErrorMsg("");

    try {
      const res = await api("/menus?limit=100");
      const list: Menu[] = (res.data || []).map((item: any) => ({
        ...item,
        description:
          item.description ||
          "Sajian premium kami yang dibuat dengan bahan-bahan pilihan.",
        image: item.image || DEFAULT_IMAGE,
        badge:
          item.stock <= 0 ? "HABIS" : item.stock <= 5 ? "STOK MENIPIS" : null,
      }));

      if (list.length === 0) {
        setErrorMsg("Belum ada menu yang tersedia.");
      }
      setMenus(list);

      // Samakan keranjang dengan data terbaru (harga, stok, menu yang sudah dihapus)
      setCart((prev) =>
        prev
          .map((c) => {
            const fresh = list.find((m) => m.id === c.id);
            if (!fresh) return null;
            return {
              ...fresh,
              qty: Math.min(c.qty, fresh.stock),
            };
          })
          .filter((c): c is CartItem => c !== null && c.qty > 0),
      );
    } catch (error) {
      console.error(error);
      setErrorMsg(
        "Koneksi terputus. Pastikan server Laravel (php artisan serve) sedang menyala.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const categories = [
    "All menu",
    "Coffee",
    "Non Coffee",
    "Pastries",
    "Food",
    "Drink",
  ];

  const filteredMenus = menus.filter((item) => {
    const itemCat = item.category.toLowerCase();
    const currentCat = currentCategory.toLowerCase();

    let matchCategory = false;

    if (currentCategory === "All menu") {
      matchCategory = true;
    } else if (currentCat === "drink") {
      matchCategory = itemCat === "coffee" || itemCat === "non coffee";
    } else {
      matchCategory = itemCat === currentCat;
    }

    const matchSearch =
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.description &&
        item.description.toLowerCase().includes(searchTerm.toLowerCase()));

    return matchCategory && matchSearch;
  });

  // ---------- Keranjang ----------
  const qtyInCart = (id: string) => cart.find((c) => c.id === id)?.qty ?? 0;

  // Tambah `qty` porsi ke keranjang, dibatasi stok yang tersedia
  const addToCart = (menu: Menu, qty = 1) => {
    if (menu.stock <= 0) return alert("Maaf, stok menu ini habis!");
    if (qtyInCart(menu.id) + qty > menu.stock) {
      return alert("Mencapai batas maksimal stok!");
    }
    setCart((prevCart) => {
      const existing = prevCart.find((c) => c.id === menu.id);
      if (existing) {
        return prevCart.map((c) =>
          c.id === menu.id ? { ...c, qty: c.qty + qty } : c,
        );
      }
      return [...prevCart, { ...menu, qty }];
    });
  };

  // ---------- Detail menu (FR-008) ----------
  const [detailMenu, setDetailMenu] = useState<Menu | null>(null);
  const [detailQty, setDetailQty] = useState(1);

  const openDetail = (menu: Menu) => {
    setDetailMenu(menu);
    setDetailQty(1);
  };

  const closeDetail = () => setDetailMenu(null);

  // Tutup modal detail dengan tombol Escape
  useEffect(() => {
    if (!detailMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailMenu]);

  const updateQty = (id: string, delta: number) => {
    setCart(
      (prevCart) =>
        prevCart
          .map((item) => {
            if (item.id === id) {
              const newQty = item.qty + delta;
              if (newQty > item.stock) return item;
              return newQty > 0 ? { ...item, qty: newQty } : null;
            }
            return item;
          })
          .filter(Boolean) as CartItem[],
    );
  };

  const totalAmount = cart.reduce(
    (sum, item) => sum + item.price * item.qty,
    0,
  );
  const totalItemsCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const formatRp = (num: number) => "Rp " + num.toLocaleString("id-ID");
  const formatTime = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  // ---------- Checkout & QRIS ----------
  const processCheckout = async () => {
    setCheckoutError("");

    if (!customerName.trim() || !tableNumber.trim()) {
      setCheckoutError("Isi nama dan nomor meja terlebih dahulu.");
      return;
    }

    setIsSubmitting(true);
    try {
      // Harga & total dihitung server; frontend hanya mengirim menu_id dan jumlah
      const res = await api("/orders", {
        method: "POST",
        body: JSON.stringify({
          customer_name: customerName.trim(),
          table_number: tableNumber.trim(),
          notes: notes.trim(),
          items: cart.map((item) => ({
            menu_id: item.id,
            quantity: item.qty,
          })),
        }),
      });

      localStorage.setItem("cafego_active_order", res.order_code);
      setActiveOrder(res);
      setIsCartOpen(false);
      setShowQrisModal(true);
      fetchMenus();
    } catch (err: any) {
      setCheckoutError(
        err.message || "Gagal membuat pesanan. Silakan coba lagi.",
      );
      fetchMenus();
    } finally {
      setIsSubmitting(false);
    }
  };

  // Cek status pembayaran setiap 3 detik selama modal QRIS terbuka
  useEffect(() => {
    if (
      !showQrisModal ||
      !activeOrder ||
      activeOrder.status !== "menunggu_pembayaran"
    )
      return;

    const code = activeOrder.order_code;

    const poll = setInterval(async () => {
      try {
        const o = await api(`/orders/${code}`);
        if (o.status !== "menunggu_pembayaran") {
          setActiveOrder((prev) =>
            prev ? { ...prev, status: o.status } : prev,
          );
          localStorage.removeItem("cafego_active_order");

          if (["dibayar", "diproses", "selesai"].includes(o.status)) {
            setCart([]);
            setCustomerName("");
            setTableNumber("");
            setNotes("");
          }
          fetchMenus();
        }
      } catch {
        // koneksi sesaat putus: coba lagi pada putaran berikutnya
      }
    }, 3000);

    return () => clearInterval(poll);
  }, [showQrisModal, activeOrder?.order_code, activeOrder?.status]);

  // Hitung mundur batas waktu pembayaran
  useEffect(() => {
    const exp = activeOrder?.payment?.expires_at;
    if (!exp || activeOrder?.status !== "menunggu_pembayaran") return;

    const tick = () =>
      setSecondsLeft(
        Math.max(0, Math.floor((new Date(exp).getTime() - Date.now()) / 1000)),
      );
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [activeOrder?.payment?.expires_at, activeOrder?.status]);

  const closeQrisModal = () => {
    localStorage.removeItem("cafego_active_order");
    setShowQrisModal(false);
    setActiveOrder(null);
    fetchMenus();
  };

  const cancelActiveOrder = async () => {
    if (!activeOrder) return;
    if (!confirm("Batalkan pesanan ini?")) return;
    try {
      await api(`/orders/${activeOrder.order_code}/cancel`, { method: "POST" });
    } catch {
      // jika sudah dibayar/kedaluwarsa, status akan terbaca pada pengecekan berikutnya
    }
    closeQrisModal();
  };

  return (
    <div className="bg-[#fbf7f3] text-[#3e2723] font-sans antialiased min-h-screen pb-12">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#fbf7f3]/90 backdrop-blur-md px-4 sm:px-6 py-3 flex justify-between items-center gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#3e2723] text-[#fbf7f3] rounded-xl flex items-center justify-center shrink-0">
            <i className="ph ph-coffee text-2xl"></i>
          </div>
          <h1 className="font-serif font-bold text-2xl tracking-tight hidden sm:block">
            CafeGo
          </h1>
        </div>

        <div className="flex gap-2 sm:gap-3 items-center justify-end flex-1 min-w-0">
          <div className="relative group flex-1 sm:flex-none min-w-0 max-w-xs">
            <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari menu..."
              className="pl-9 pr-4 py-2 w-full sm:w-56 md:w-64 rounded-full bg-white border border-gray-200 shadow-sm focus:outline-none focus:border-[#a77b5a] text-sm"
            />
          </div>

          <button
            onClick={() => setIsCartOpen(true)}
            className="w-10 h-10 shrink-0 rounded-full bg-[#3e2723] flex items-center justify-center text-white relative hover:scale-105 transition shadow-sm"
          >
            <i className="ph ph-shopping-bag text-xl"></i>
            {totalItemsCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center border-2 border-white animate-bounce">
                {totalItemsCount}
              </span>
            )}
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        <section className="mb-5 sm:mb-8 relative">
          <p className="text-xs font-semibold tracking-widest text-[#a77b5a] uppercase mb-2 sm:mb-3 flex items-center gap-2">
            <i className="ph-fill ph-sparkle text-sm"></i> Made fresh, just for
            you
          </p>
          <h2 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold leading-tight mb-2 sm:mb-4 text-[#3e2723]">
            Good mood, <br />
            <span className="italic text-[#a77b5a]">great coffee.</span>
          </h2>
          <p className="text-sm sm:text-base text-gray-600 max-w-md">
            Pilih menu favoritmu, pesanan akan langsung diteruskan ke dapur.
          </p>
        </section>

        <div className="flex overflow-x-auto gap-2 sm:gap-3 py-2 mb-4 sm:mb-6 no-scrollbar -mx-4 px-4 sm:-mx-6 sm:px-6 md:mx-0 md:px-0">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCurrentCategory(cat)}
              className={`whitespace-nowrap px-4 sm:px-6 py-2 sm:py-2.5 rounded-full font-medium text-sm transition-all shadow-sm ${
                currentCategory === cat
                  ? "bg-[#3e2723] text-white shadow-md"
                  : "bg-white text-gray-600 hover:bg-gray-50 border border-gray-100"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* TAMPILAN GRID MENU */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6 min-h-[300px]">
          {isLoading && menus.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-20 text-gray-400">
              <p className="font-bold text-lg animate-pulse">
                Memuat menu lezat untukmu...
              </p>
            </div>
          ) : errorMsg ? (
            <div className="col-span-full flex flex-col items-center justify-center py-20 text-red-500 bg-red-50 rounded-3xl border border-red-100">
              <p className="font-bold text-lg">{errorMsg}</p>
              <p className="text-sm mt-2 text-red-400">
                Cek terminal VS Code untuk memastikan backend berjalan.
              </p>
            </div>
          ) : filteredMenus.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-20 text-gray-400">
              <p className="font-medium">
                Tidak ada menu yang sesuai dengan pencarian.
              </p>
            </div>
          ) : (
            filteredMenus.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => openDetail(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") openDetail(item);
                }}
                aria-label={`Lihat detail ${item.name}`}
                className="bg-white rounded-2xl sm:rounded-[2rem] p-2.5 sm:p-4 shadow-sm hover:shadow-lg transition-all duration-300 relative group flex flex-col h-full border border-gray-50 cursor-pointer focus:outline-none focus:ring-2 focus:ring-cafe-accent"
              >
                {item.badge && (
                  <span
                    className={`absolute top-4 left-4 sm:top-6 sm:left-6 backdrop-blur text-[9px] sm:text-[10px] font-bold px-2 sm:px-3 py-1 sm:py-1.5 rounded-full shadow-sm z-10 ${
                      item.stock <= 0
                        ? "bg-red-500 text-white"
                        : "bg-white/90 text-[#3e2723]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}

                <div className="w-full aspect-[4/3] rounded-xl sm:rounded-[1.5rem] overflow-hidden mb-2 sm:mb-4 relative bg-gray-100">
                  <img
                    src={item.image}
                    alt={item.name}
                    className={`w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 ${
                      item.stock <= 0 ? "grayscale opacity-70" : ""
                    }`}
                  />
                </div>

                <div className="flex flex-col flex-grow px-1 sm:px-2">
                  <div className="flex justify-between items-center gap-1 mb-1">
                    <p className="text-[9px] sm:text-[10px] font-bold text-[#a77b5a] uppercase tracking-wider sm:tracking-widest truncate">
                      {item.category}
                    </p>
                    <p className="text-[10px] sm:text-xs font-semibold text-gray-400 whitespace-nowrap">
                      Stok: {item.stock}
                    </p>
                  </div>
                  <h4 className="font-serif font-bold text-base sm:text-xl mb-1 sm:mb-3 leading-tight text-[#3e2723]">
                    {item.name}
                  </h4>

                  <div className="mt-auto flex justify-between items-center gap-1 pt-1 sm:pt-2">
                    <span className="font-bold text-sm sm:text-lg text-[#3e2723] whitespace-nowrap">
                      {formatRp(item.price)}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        addToCart(item);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                      aria-label={`Tambah ${item.name} ke keranjang`}
                      disabled={item.stock <= 0}
                      className={`w-8 h-8 sm:w-11 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition-all shadow-sm ${
                        item.stock > 0
                          ? "bg-[#fbf7f3] text-[#3e2723] border border-[#ebdccc] hover:bg-[#3e2723] hover:text-white"
                          : "bg-gray-200 text-gray-400"
                      }`}
                    >
                      <i className="ph ph-plus text-base sm:text-xl"></i>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </main>

      {/* Area Keranjang / Cart */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-end">
          <div className="bg-white w-full sm:max-w-md h-[100dvh] flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
            <div className="px-4 py-3 sm:p-5 border-b border-gray-100 flex justify-between items-center bg-[#fbf7f3]">
              <h2 className="font-serif font-bold text-xl text-[#3e2723]">
                Pesanan Anda
              </h2>
              <button
                onClick={() => setIsCartOpen(false)}
                className="w-8 h-8 rounded-full bg-gray-200 text-gray-700 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 min-h-[96px] overflow-y-auto p-3 sm:p-5 flex flex-col gap-3 bg-gray-50/50">
              {cart.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
                  <p className="mt-4 font-medium">Keranjang masih kosong</p>
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.id}
                    className="flex gap-3 bg-white p-2.5 sm:p-3 rounded-2xl border border-gray-100 shadow-sm items-center"
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <h5 className="font-bold text-sm text-[#3e2723] truncate">
                        {item.name}
                      </h5>
                      <p className="text-[#a77b5a] text-sm font-semibold">
                        {formatRp(item.price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 bg-gray-50 rounded-full p-1 border border-gray-200 shrink-0">
                      <button
                        onClick={() => updateQty(item.id, -1)}
                        className="w-7 h-7 bg-white rounded-full font-bold shadow-sm"
                      >
                        -
                      </button>
                      <span className="font-bold text-sm w-4 text-center">
                        {item.qty}
                      </span>
                      <button
                        onClick={() => updateQty(item.id, 1)}
                        className="w-7 h-7 bg-[#3e2723] text-white rounded-full font-bold shadow-sm"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Area Input Data Pelanggan */}
            <div className="p-4 sm:p-5 border-t border-gray-100 bg-white shadow-[0_-10px_40px_rgba(0,0,0,0.05)] space-y-3 max-h-[70dvh] overflow-y-auto">
              {cart.length > 0 && (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Masukkan Nama Anda"
                    maxLength={100}
                    className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-[#a77b5a] outline-none text-sm font-bold text-[#3e2723]"
                  />
                  <input
                    type="text"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder="Nomor Meja"
                    maxLength={20}
                    className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-[#a77b5a] outline-none text-sm font-bold text-[#3e2723]"
                  />
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Catatan (opsional), mis. kopi tanpa gula"
                    maxLength={300}
                    rows={2}
                    className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-[#a77b5a] outline-none text-sm text-[#3e2723] resize-none"
                  />
                  <p className="text-xs text-gray-500">
                    Pembayaran melalui QRIS. Pesanan diteruskan ke kasir setelah
                    pembayaran berhasil.
                  </p>
                </div>
              )}

              {checkoutError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {checkoutError}
                </div>
              )}

              <div className="flex justify-between items-center pt-1">
                <span className="text-sm sm:text-base text-gray-600 font-medium">
                  Total Pembayaran
                </span>
                <span className="text-xl sm:text-2xl font-black text-[#3e2723]">
                  {formatRp(totalAmount)}
                </span>
              </div>
              <button
                onClick={processCheckout}
                disabled={cart.length === 0 || isSubmitting}
                className={`w-full py-3.5 rounded-xl font-bold text-white shadow-lg transition-all ${
                  cart.length > 0
                    ? "bg-[#3e2723] hover:bg-[#a77b5a] active:scale-95"
                    : "bg-gray-400"
                }`}
              >
                {isSubmitting ? "Memproses..." : "Bayar dengan QRIS"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DETAIL MENU (FR-008) */}
      {detailMenu &&
        (() => {
          const fresh = menus.find((m) => m.id === detailMenu.id) ?? detailMenu;
          const inCart = qtyInCart(fresh.id);
          const available = Math.max(0, fresh.stock - inCart);
          const qty = Math.min(detailQty, Math.max(1, available));
          const soldOut = fresh.stock <= 0;

          return (
            <div
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
              onClick={closeDetail}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="detail-menu-title"
                onClick={(e) => e.stopPropagation()}
                className="bg-white w-full sm:max-w-lg rounded-t-4xl sm:rounded-4xl overflow-hidden shadow-2xl max-h-[92dvh] flex flex-col animate-in fade-in zoom-in duration-200"
              >
                <div className="relative h-48 sm:h-64 bg-gray-100 shrink-0">
                  <img
                    src={fresh.image}
                    alt={fresh.name}
                    className={`w-full h-full object-cover ${soldOut ? "grayscale opacity-70" : ""}`}
                  />
                  <button
                    onClick={closeDetail}
                    aria-label="Tutup detail menu"
                    className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 text-white font-bold backdrop-blur"
                  >
                    ✕
                  </button>
                  {fresh.badge && (
                    <span
                      className={`absolute top-4 left-4 text-[10px] font-bold px-3 py-1.5 rounded-full shadow-sm ${
                        soldOut ? "bg-red-500 text-white" : "bg-white/90 text-cafe-text"
                      }`}
                    >
                      {fresh.badge}
                    </span>
                  )}
                </div>

                <div className="p-5 sm:p-6 space-y-3 sm:space-y-4 overflow-y-auto">
                  <div>
                    <p className="text-xs font-bold text-cafe-accent uppercase tracking-widest">
                      {fresh.category}
                    </p>
                    <h3
                      id="detail-menu-title"
                      className="font-serif text-2xl sm:text-3xl font-bold text-cafe-text leading-tight"
                    >
                      {fresh.name}
                    </h3>
                  </div>

                  <p className="text-sm sm:text-base text-gray-600 leading-relaxed">{fresh.description}</p>

                  <div className="flex justify-between items-center gap-2 text-sm">
                    <span className="text-xl sm:text-2xl font-black text-cafe-text">
                      {formatRp(fresh.price)}
                    </span>
                    <span className="font-semibold text-gray-500 text-right">
                      Stok: {fresh.stock}
                      {inCart > 0 && ` · ${inCart} di keranjang`}
                    </span>
                  </div>

                  {soldOut ? (
                    <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-center text-sm font-bold text-red-600">
                      Maaf, menu ini sedang habis.
                    </div>
                  ) : available === 0 ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-center text-sm font-semibold text-amber-800">
                      Seluruh stok yang tersedia sudah ada di keranjangmu.
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 pt-2">
                      <div className="flex items-center gap-2 sm:gap-3 bg-gray-50 rounded-full p-1.5 border border-gray-200 shrink-0">
                        <button
                          onClick={() => setDetailQty(Math.max(1, qty - 1))}
                          disabled={qty <= 1}
                          aria-label="Kurangi jumlah"
                          className="w-9 h-9 bg-white rounded-full font-bold shadow-sm disabled:opacity-40"
                        >
                          -
                        </button>
                        <span className="font-bold w-6 text-center" aria-live="polite">
                          {qty}
                        </span>
                        <button
                          onClick={() => setDetailQty(Math.min(available, qty + 1))}
                          disabled={qty >= available}
                          aria-label="Tambah jumlah"
                          className="w-9 h-9 bg-cafe-text text-white rounded-full font-bold shadow-sm disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                      <button
                        onClick={() => {
                          addToCart(fresh, qty);
                          closeDetail();
                        }}
                        className="flex-1 min-w-0 py-3 sm:py-3.5 px-3 rounded-xl text-sm sm:text-base font-bold text-white bg-cafe-text hover:bg-cafe-accent active:scale-95 transition shadow-lg"
                      >
                        Tambah · {formatRp(fresh.price * qty)}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      {/* MODAL QRIS */}
      {showQrisModal && activeOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-[2rem] p-5 sm:p-6 text-center space-y-3 sm:space-y-4 shadow-2xl max-h-[95dvh] overflow-y-auto animate-in fade-in zoom-in duration-200">
            {activeOrder.status === "menunggu_pembayaran" && (
              <>
                <h3 className="font-serif font-bold text-2xl text-[#3e2723]">
                  Scan QRIS Pembayaran
                </h3>
                <p className="text-xs text-gray-500">
                  Scan dengan m-Banking atau E-Wallet Anda. Halaman ini otomatis
                  berubah setelah pembayaran berhasil.
                </p>

                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 flex justify-center">
                  {activeOrder.payment?.qr_url ? (
                    <img
                      src={activeOrder.payment.qr_url}
                      alt="Kode QRIS"
                      className="w-48 h-48 object-contain rounded-lg"
                    />
                  ) : (
                    <p className="text-sm text-gray-500 py-16">
                      QR belum tersedia
                    </p>
                  )}
                </div>

                <div className="bg-[#fbf7f3] p-3 rounded-2xl border border-[#ebdccc] space-y-1">
                  <p className="text-[10px] font-bold text-[#a77b5a] uppercase tracking-wider">
                    Total Tagihan
                  </p>
                  <p className="text-xl font-black text-[#3e2723]">
                    {formatRp(activeOrder.total_amount)}
                  </p>
                  <p className="text-xs text-gray-500">
                    Kode pesanan: <b>{activeOrder.order_code}</b>
                  </p>
                  <p className="text-sm font-bold text-red-600">
                    Bayar dalam {formatTime(secondsLeft)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={cancelActiveOrder}
                  className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 py-3 rounded-xl font-bold transition text-sm"
                >
                  Batalkan Pesanan
                </button>
              </>
            )}

            {["dibayar", "diproses", "selesai"].includes(
              activeOrder.status,
            ) && (
              <>
                <div className="text-5xl">✅</div>
                <h3 className="font-serif font-bold text-2xl text-[#3e2723]">
                  Pembayaran Berhasil
                </h3>
                <p className="text-sm text-gray-600">
                  Pesanan <b>{activeOrder.order_code}</b> sudah diteruskan ke
                  kasir. Simpan kode ini untuk memantau pesananmu.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={closeQrisModal}
                    className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 py-3 rounded-xl font-bold text-sm"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/pesanan/${activeOrder.order_code}`)
                    }
                    className="flex-1 bg-[#3e2723] hover:bg-[#a77b5a] text-white py-3 rounded-xl font-bold text-sm"
                  >
                    Pantau Pesanan
                  </button>
                </div>
              </>
            )}

            {["kedaluwarsa", "dibatalkan"].includes(activeOrder.status) && (
              <>
                <div className="text-5xl">⌛</div>
                <h3 className="font-serif font-bold text-2xl text-[#3e2723]">
                  Pesanan {activeOrder.status}
                </h3>
                <p className="text-sm text-gray-600">
                  Pembayaran tidak diterima. Stok sudah dikembalikan, silakan
                  pesan lagi.
                </p>
                <button
                  type="button"
                  onClick={closeQrisModal}
                  className="w-full bg-[#3e2723] text-white py-3 rounded-xl font-bold text-sm"
                >
                  Tutup
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

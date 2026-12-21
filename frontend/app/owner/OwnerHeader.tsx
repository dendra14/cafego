"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/lib/api";

const LINKS = [
  { href: "/owner", label: "Dashboard" },
  { href: "/owner/riwayat", label: "Riwayat Pesanan" },
  { href: "/owner/akun", label: "Kelola Akun" },
  { href: "/kasir", label: "Antrean Kasir" },
];

// Header + navigasi bersama untuk halaman Owner
export default function OwnerHeader({ subtitle }: { subtitle: string }) {
  const pathname = usePathname();

  return (
    <header className="bg-white border-b border-slate-100 px-6 py-4 sticky top-0 z-30">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-cafe-text rounded-xl flex items-center justify-center text-white text-lg">
            ☕
          </div>
          <div>
            <h1 className="font-bold text-gray-800 text-lg leading-none">
              CafeGo
            </h1>
            <p className="text-xs text-gray-500">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="text-sm px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium"
          >
            Menu Customer
          </Link>
          <button
            onClick={logout}
            className="text-sm px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-medium"
          >
            Keluar
          </button>
        </div>
      </div>
      <nav className="mt-3 flex gap-1 overflow-x-auto">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
              pathname === l.href
                ? "bg-cafe-text text-white"
                : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getRole, getToken } from "./api";

// Pakai di halaman Admin. Tanpa token/role yang sesuai -> diarahkan ke /admin/login
export function useAuthGuard(allowed: string[]) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = getToken();
    const role = getRole();

    if (!token || !role || !allowed.includes(role)) {
      router.replace("/admin/login");
      return;
    }
    setReady(true);
  }, []);

  return ready;
}

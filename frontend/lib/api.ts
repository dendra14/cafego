export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1";

export const getToken = () =>
  typeof window === "undefined" ? null : localStorage.getItem("token");

export const getRole = () =>
  typeof window === "undefined" ? null : localStorage.getItem("role");

export const clearSession = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("role");
};

type Options = RequestInit & { auth?: boolean };

// Satu pintu untuk semua pemanggilan API.
// auth: true -> kirim header Bearer; bila 401 (token habis) -> logout & ke /admin/login
export async function api<T = any>(
  path: string,
  options: Options = {},
): Promise<T> {
  const { auth, headers, ...rest } = options;

  const res = await fetch(`${API_URL}${path}`, {
    cache: "no-store",
    ...rest,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(auth && getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      ...headers,
    },
  });

  if (res.status === 401 && auth) {
    clearSession();
    window.location.href = "/admin/login";
    throw new Error("Sesi berakhir, silakan login kembali.");
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const firstError = data?.errors
      ? Object.values(data.errors).flat()[0]
      : null;
    const err: any = new Error(
      (firstError as string) || data?.message || "Terjadi kesalahan",
    );
    err.status = res.status;
    throw err;
  }

  return data as T;
}
export async function logout() {
  try {
    await api("/auth/logout", { method: "POST", auth: true });
  } catch {}
  clearSession();
  window.location.href = "/admin/login";
}

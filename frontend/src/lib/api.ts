// Use VITE_API_URL in dev (points to localhost:4000 via proxy or directly).
// In production, if unset, use "" (relative) so the frontend and backend
// can be served from the same origin (single Railway deployment).
const BASE = import.meta.env.VITE_API_URL ?? "";

function getToken(): string | null {
  return localStorage.getItem("krikbuzz_token");
}

export function setToken(token: string): void {
  localStorage.setItem("krikbuzz_token", token);
}

export function clearToken(): void {
  localStorage.removeItem("krikbuzz_token");
  localStorage.removeItem("krikbuzz_user");
}

export function getUser(): { id: string; email: string; name: string; role: string } | null {
  const raw = localStorage.getItem("krikbuzz_user");
  return raw ? JSON.parse(raw) : null;
}

export function setUser(user: object): void {
  localStorage.setItem("krikbuzz_user", JSON.stringify(user));
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const data = await res.json();

  if (!res.ok) {
    throw Object.assign(new Error(data.error || "Request failed"), { status: res.status, data });
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body) }),
};

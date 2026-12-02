/**
 * Thin fetch adapter for the existing Spring Boot REST API.
 *
 *  - On the server it calls API_BASE_URL directly.
 *  - In the browser it calls /backend/* (proxied by next.config.ts), so the
 *    Spring session cookie stays same-origin and the API URL is never exposed.
 *
 * Nothing here fabricates data: callers receive an explicit ok / error result
 * and must render real empty / unavailable states.
 */
export type ApiResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: string; status: number };

const isServer = typeof window === "undefined";
const SERVER_BASE = process.env.API_BASE_URL ?? "http://localhost:8080/api";

function base() {
  return isServer ? SERVER_BASE : "/backend";
}

function csrfCookie() {
  if (typeof document === "undefined") return undefined;
  const pair = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith("XSRF-TOKEN="));
  return pair ? decodeURIComponent(pair.slice("XSRF-TOKEN=".length)) : undefined;
}

type Opts = {
  revalidate?: number | false;
  signal?: AbortSignal;
  timeoutMs?: number;
  cookie?: string;
};

async function request<T>(method: string, path: string, body?: unknown, opts: Opts = {}): Promise<ApiResult<T>> {
  const url = `${base()}${path}`;
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let csrf = !isServer && !["GET", "HEAD", "OPTIONS"].includes(method) ? csrfCookie() : undefined;
  if (!isServer && !["GET", "HEAD", "OPTIONS"].includes(method) && !csrf) {
    try { await fetch("/backend/auth/csrf", { credentials: "include", cache: "no-store" }); csrf = csrfCookie(); } catch { /* the request below reports network failure */ }
  }
  const init: RequestInit & { next?: { revalidate?: number | false } } = {
    method,
    headers: {
      Accept: "application/json",
      ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
      ...(csrf ? { "X-XSRF-TOKEN": csrf } : {}),
      ...(opts.cookie ? { Cookie: opts.cookie } : {}),
    },
    body: body ? (isForm ? (body as FormData) : JSON.stringify(body)) : undefined,
    signal: opts.signal ?? AbortSignal.timeout(opts.timeoutMs ?? 8000),
    credentials: isServer ? undefined : "include",
  };
  if (isServer && method === "GET") {
    init.next = { revalidate: opts.revalidate ?? 60 };
  } else if (isServer) {
    init.cache = "no-store";
  }
  try {
    const res = await fetch(url, init);
    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const j = await res.json();
        msg = j.message ?? j.error ?? msg;
      } catch {}
      return { ok: false, error: msg, status: res.status };
    }
    if (res.status === 204) return { ok: true, data: undefined as T, status: 204 };
    const ct = res.headers.get("content-type") ?? "";
    const data = ct.includes("json") ? ((await res.json()) as T) : ((await res.text()) as unknown as T);
    return { ok: true, data, status: res.status };
  } catch (e) {
    const msg = e instanceof Error && e.name === "TimeoutError" ? "The server took too long to respond." : "The server could not be reached.";
    return { ok: false, error: msg, status: 0 };
  }
}

export const api = {
  get: <T>(path: string, opts?: Opts) => request<T>("GET", path, undefined, opts),
  post: <T>(path: string, body?: unknown, opts?: Opts) => request<T>("POST", path, body, opts),
  patch: <T>(path: string, body?: unknown, opts?: Opts) => request<T>("PATCH", path, body, opts),
  put: <T>(path: string, body?: unknown, opts?: Opts) => request<T>("PUT", path, body, opts),
  del: <T>(path: string, opts?: Opts) => request<T>("DELETE", path, undefined, opts),
};

export function qs(params: Record<string, string | number | undefined | null>) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : "";
}

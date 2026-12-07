/**
 * Thin fetch adapter for the REST API (the Node.js backend in backend-node/, or Spring Boot with BACKEND_MODE=spring).
 *
 *  - On the server it calls the in-process API (or API_BASE_URL when the API runs elsewhere).
 *  - In the browser it calls /backend/* (proxied by next.config.ts), so the
 *    Spring session cookie stays same-origin and the API URL is never exposed.
 *
 * Nothing here fabricates data: callers receive an explicit ok / error result
 * and must render real empty / unavailable states.
 */
export type ApiResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: string; status: number; body?: unknown };

import { humanToken, needsHumanCheck } from "@/lib/turnstile";

const isServer = typeof window === "undefined";
const SERVER_BASE = process.env.API_BASE_URL ?? "http://localhost:8080/api";

function base() {
  return isServer ? SERVER_BASE : "/backend";
}

type Dispatch = (req: Request, path: string) => Promise<Response>;

/**
 * On the server, the Node.js API runs in this same process (registered by src/instrumentation.ts), so pages call it
 * directly instead of making an HTTP request to themselves. Without it (BACKEND_MODE=spring), API_BASE_URL is used.
 */
function send(url: string, path: string, init: RequestInit & { next?: unknown }): Promise<Response> {
  const local = isServer ? ((globalThis as Record<symbol, unknown>)[Symbol.for("tps.backend.dispatch")] as Dispatch | undefined) : undefined;
  if (!local) return fetch(url, init);
  const { next: _cacheHint, ...rest } = init;
  void _cacheHint;
  return local(new Request(`http://localhost/backend${path}`, rest), path.split("?")[0]);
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
  const csrf = !isServer && !["GET", "HEAD", "OPTIONS"].includes(method) ? await ensureCsrf() : undefined;
  const human = !isServer && needsHumanCheck(method, path) ? await humanToken() : undefined;
  const init: RequestInit & { next?: { revalidate?: number | false } } = {
    method,
    headers: {
      Accept: "application/json",
      ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
      ...(csrf ? { "X-XSRF-TOKEN": csrf } : {}),
      ...(human ? { "X-Turnstile-Token": human } : {}),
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
    const res = await send(url, path, init);
    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      let parsed: unknown;
      try {
        parsed = await res.json();
        const j = parsed as { message?: string; error?: string };
        msg = j.message ?? j.error ?? msg;
      } catch {}
      return { ok: false, error: msg, status: res.status, body: parsed };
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

/** The CSRF token for a browser write, fetching the cookie first if this browser has none yet. */
export async function ensureCsrf(): Promise<string | undefined> {
  let token = csrfCookie();
  if (!token) {
    try { await fetch("/backend/auth/csrf", { credentials: "include", cache: "no-store" }); token = csrfCookie(); } catch { /* reported by the request itself */ }
  }
  return token;
}

/**
 * Multipart POST from the browser with upload progress (fetch cannot report upload progress).
 * Same result shape as `api`: status 0 means the server could not be reached; nothing is ever reported as saved
 * unless the server answered 2xx.
 */
export async function uploadForm<T>(path: string, form: FormData, opts: { onProgress?: (fraction: number) => void; timeoutMs?: number; signal?: AbortSignal } = {}): Promise<ApiResult<T>> {
  const csrf = await ensureCsrf();
  const human = needsHumanCheck("POST", path) ? await humanToken() : undefined;
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/backend${path}`);
    xhr.withCredentials = true;
    xhr.timeout = opts.timeoutMs ?? 120_000;
    xhr.setRequestHeader("Accept", "application/json");
    if (csrf) xhr.setRequestHeader("X-XSRF-TOKEN", csrf);
    if (human) xhr.setRequestHeader("X-Turnstile-Token", human);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) opts.onProgress?.(e.loaded / e.total); };
    const fail = (error: string) => resolve({ ok: false, error, status: 0 });
    xhr.onerror = () => fail("The server could not be reached.");
    xhr.ontimeout = () => fail("The upload took too long. Check your connection and try again.");
    xhr.onabort = () => fail("The upload was cancelled.");
    opts.signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.onload = () => {
      let body: unknown;
      try { body = xhr.responseText ? JSON.parse(xhr.responseText) : undefined; } catch { body = undefined; }
      if (xhr.status >= 200 && xhr.status < 300) return resolve({ ok: true, data: body as T, status: xhr.status });
      const j = (body ?? {}) as { message?: string; error?: string };
      resolve({ ok: false, error: j.message ?? j.error ?? `Request failed (${xhr.status})`, status: xhr.status, body });
    };
    xhr.send(form);
  });
}

/**
 * True when a failed result means "our server is down or unreachable" rather than "the server refused this input".
 * The Next proxy answers 500 when the API is unreachable, and gateways answer 502–504, so those count too.
 */
export const isUnavailable = (r: { ok: false; status: number }) => r.status === 0 || r.status === 500 || r.status === 502 || r.status === 503 || r.status === 504;

export function qs(params: Record<string, string | number | undefined | null>) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : "";
}

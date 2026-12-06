/**
 * Cloudflare Turnstile for the public forms, used by the API client (client.ts) for the POSTs the API checks
 * (backend TurnstileFilter.PROTECTED). Does nothing unless NEXT_PUBLIC_TURNSTILE_SITE_KEY is set at build time.
 * Each submit gets a fresh single-use token from an invisible widget; Cloudflare shows a visible check only when it
 * is unsure (appearance "interaction-only"). The script loads on the first protected submit, not on page load.
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const PROTECTED = new Set(["/enquiries", "/requests/custom", "/leads/interest", "/leads/catalogue", "/leads/custom"]);

type Turnstile = {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: Turnstile } }

export const needsHumanCheck = (method: string, path: string) => !!SITE_KEY && method === "POST" && PROTECTED.has(path.split("?")[0]);

let loading: Promise<Turnstile> | null = null;
function load(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile unavailable")));
    s.onerror = () => { loading = null; reject(new Error("Turnstile unavailable")); };
    document.head.appendChild(s);
  });
  return loading;
}

/** A fresh token, or undefined if the check could not run (the API then refuses with a clear message). */
export async function humanToken(timeoutMs = 30000): Promise<string | undefined> {
  let ts: Turnstile;
  try { ts = await load(); } catch { return undefined; }
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483000";
  document.body.appendChild(box);
  return new Promise<string | undefined>((resolve) => {
    let id = "";
    const done = (token?: string) => { clearTimeout(timer); try { if (id) ts.remove(id); } catch { /* widget already gone */ } box.remove(); resolve(token); };
    const timer = setTimeout(() => done(undefined), timeoutMs);
    id = ts.render(box, {
      sitekey: SITE_KEY,
      appearance: "interaction-only",
      action: "form",
      callback: (token: string) => done(token),
      "error-callback": () => done(undefined),
      "timeout-callback": () => done(undefined),
    });
  });
}

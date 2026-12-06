/**
 * First-party, consent-based analytics client.
 *
 * Nothing is stored or sent until the visitor chooses "Accept analytics". Then:
 *  - a random visitor ID (localStorage) and a session ID that rotates after 30 minutes
 *    of inactivity are created — no fingerprinting, no third-party scripts;
 *  - page views, engaged time per page and a short allow-list of events are sent to
 *    /backend/analytics/events with navigator.sendBeacon.
 * Withdrawing consent deletes both IDs. See /cookie-policy.
 */
export const CONSENT_KEY = "tps-consent"; // "all" | "essential"
const VISITOR_KEY = "tps-vid";
const SESSION_KEY = "tps-session";
const UTM_KEY = "tps-utm";
const SESSION_IDLE_MS = 30 * 60 * 1000;
const ENDPOINT = "/backend/analytics/events";

export type TrackEvent =
  | "whatsapp_click" | "call_click" | "email_click" | "enquiry_submit" | "custom_request_submit"
  | "finder_complete" | "project_save" | "project_compare" | "search" | "outbound_click"
  | "request_form_open" | "request_form_start" | "category_view";

type Utm = { utmSource?: string; utmMedium?: string; utmCampaign?: string };

export const CONSENT_OPEN_EVENT = "tps:consent-open";
export const CONSENT_CHANGE_EVENT = "tps:consent-change";

export function readConsent(): string | null {
  try { return localStorage.getItem(CONSENT_KEY); } catch { return null; }
}

export function writeConsent(value: "all" | "essential") {
  try {
    localStorage.setItem(CONSENT_KEY, value);
    if (value !== "all") {
      localStorage.removeItem(VISITOR_KEY);
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(UTM_KEY);
    }
  } catch { /* storage unavailable: nothing is tracked */ }
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGE_EVENT, { detail: value }));
}

/** Analytics only runs with consent, in a real browser session, and never on admin pages. */
export function analyticsEnabled() {
  if (typeof window === "undefined") return false;
  if (readConsent() !== "all") return false;
  const automated = navigator.webdriver && !(window as unknown as { __tpsAnalyticsTest?: boolean }).__tpsAnalyticsTest;
  return !automated && !location.pathname.startsWith("/admin");
}

function uuid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 0x3) | 0x8).toString(16); });
}

function ids(): { visitorId: string; sessionId: string; isNewSession: boolean } | null {
  try {
    let visitorId = localStorage.getItem(VISITOR_KEY);
    if (!visitorId) { visitorId = uuid(); localStorage.setItem(VISITOR_KEY, visitorId); }
    const now = Date.now();
    let session: { id: string; last: number } | null = null;
    try { session = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null"); } catch { session = null; }
    const isNewSession = !session || typeof session.id !== "string" || now - session.last > SESSION_IDLE_MS;
    if (isNewSession) session = { id: uuid(), last: now };
    session!.last = now;
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return { visitorId, sessionId: session!.id, isNewSession };
  } catch {
    return null;
  }
}

function utm(isNewSession: boolean): Utm {
  try {
    const q = new URLSearchParams(location.search);
    const fresh: Utm = { utmSource: q.get("utm_source") ?? undefined, utmMedium: q.get("utm_medium") ?? undefined, utmCampaign: q.get("utm_campaign") ?? undefined };
    if (fresh.utmSource || fresh.utmMedium || fresh.utmCampaign) { sessionStorage.setItem(UTM_KEY, JSON.stringify(fresh)); return fresh; }
    if (isNewSession) sessionStorage.removeItem(UTM_KEY);
    return JSON.parse(sessionStorage.getItem(UTM_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function send(payload: Record<string, unknown>) {
  const body = JSON.stringify(payload);
  try {
    if (navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: "application/json" }))) return;
  } catch { /* fall through to fetch */ }
  fetch(ENDPOINT, { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true, credentials: "same-origin" }).catch(() => {});
}

let firstHit = true;

export function trackPageView(path: string) {
  if (!analyticsEnabled()) return;
  const id = ids();
  if (!id) return;
  // The external referrer only matters for the first page of a session.
  const referrer = firstHit || id.isNewSession ? document.referrer || undefined : undefined;
  firstHit = false;
  send({ type: "page_view", path, visitorId: id.visitorId, sessionId: id.sessionId, referrer, ...utm(id.isNewSession) });
}

export function trackEngagement(path: string, seconds: number) {
  if (!analyticsEnabled() || seconds < 1) return;
  const id = ids();
  if (!id) return;
  send({ type: "engagement", path, visitorId: id.visitorId, sessionId: id.sessionId, seconds: Math.min(Math.round(seconds), 1800) });
}

export function track(name: TrackEvent, label?: string) {
  if (!analyticsEnabled()) return;
  const id = ids();
  if (!id) return;
  send({ type: "event", name, label: label?.slice(0, 160), path: location.pathname, visitorId: id.visitorId, sessionId: id.sessionId, ...utm(id.isNewSession) });
}

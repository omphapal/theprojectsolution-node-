"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, BarChart3, ChevronDown, ClipboardList, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { safeNext } from "@/components/admin/AdminShell";

type Notice = { tone: "info" | "ok" | "error"; text: string } | null;
type Options = { google: boolean; passwordLogin: boolean };

/** Messages for ?error= values set by the API's Google callback. */
const GOOGLE_ERRORS: Record<string, string> = {
  denied: "Access denied. Your Google account is not authorized to access this administration panel.",
  cancelled: "Google sign-in was cancelled. Choose Continue with Google to try again.",
  expired: "That sign-in attempt expired or was opened in another tab. Choose Continue with Google to start again.",
  google: "Google sign-in could not be completed. Try again in a moment.",
  unavailable: "Google sign-in is not set up on the server yet. Ask the site owner to add the Google client settings.",
};

/**
 * Admin sign-in. "Continue with Google" is a normal page navigation to the API, which sends the browser to Google
 * and back, verifies Google's signed ID token on the server and checks the authorized-accounts list. The browser
 * never handles tokens or secrets; the result is an HttpOnly session cookie. The password form remains for existing
 * password accounts while the server allows it (ADMIN_PASSWORD_LOGIN).
 */
export default function AdminLoginPage() {
  const router = useRouter();
  const [options, setOptions] = useState<Options | null>(null);
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [caps, setCaps] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ username?: string; password?: string }>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [next, setNext] = useState("/admin");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const userRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setNext(safeNext(p.get("next")));
    const err = p.get("error");
    if (err) setNotice({ tone: "error", text: GOOGLE_ERRORS[err] ?? GOOGLE_ERRORS.google });
    else if (p.get("expired")) setNotice({ tone: "info", text: "Your session ended. Sign in again to continue where you left off." });
    else if (p.get("signedOut")) setNotice({ tone: "ok", text: "You have signed out." });
    // Already signed in (e.g. a bookmarked login page): go straight in. Not after "session ended" or a refusal, so a
    // page that keeps refusing requests can never bounce between here and the dashboard.
    if (!p.get("expired") && !err) api.get(E.session, { timeoutMs: 6000 }).then((r) => { if (r.ok) router.replace(safeNext(p.get("next"))); });
    api.get<Options>(E.signInOptions, { timeoutMs: 8000 }).then((r) => {
      if (r.ok) { setOptions(r.data); if (!r.data.google && r.data.passwordLogin) setPasswordOpen(true); }
      else setOptionsFailed(true);
    });
    // Coming back with the browser's Back button after leaving for Google: make the button usable again.
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) setGoogleBusy(false); };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [router]);

  useEffect(() => { if (passwordOpen) userRef.current?.focus(); }, [passwordOpen]);

  function continueWithGoogle() {
    setGoogleBusy(true);
    window.location.assign(`/backend${E.googleStart}?next=${encodeURIComponent(next)}`);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const username = String(fd.get("username") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    const errs = { username: username ? undefined : "Enter your username.", password: password ? undefined : "Enter your password." };
    setFieldErr(errs); setError(null);
    if (errs.username || errs.password) return;
    setBusy(true);
    const r = await api.post(E.login, { username, password }, { timeoutMs: 15000 });
    if (r.ok) { setNotice(null); router.replace(next); return; }
    setBusy(false);
    setError(r.status === 401 ? "That username and password don't match an active administrator account."
      : r.status === 429 ? "Too many sign-in attempts. Wait a few minutes, then try again."
      : r.status === 403 ? (r.error?.includes("turned off") ? "Password sign-in is turned off. Use Continue with Google." : "The sign-in form expired. Reload the page and try again.")
      : r.status === 0 ? "The server could not be reached. Check your connection or that the backend is running."
      : r.error);
  }

  const googleReady = options?.google ?? false;
  const showPassword = options?.passwordLogin ?? false;

  return (
    <div className="grid min-h-dvh bg-[linear-gradient(160deg,#f7f5fb_0%,#f3f6fa_45%,#fbf7f2_100%)] lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <aside className="stage grain on-dark relative hidden overflow-hidden p-12 lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <span className="orb orb-a left-[-20%] top-[-25%] h-[32rem] w-[32rem] bg-[radial-gradient(closest-side,rgba(124,58,180,.45),transparent)]" />
          <span className="orb orb-b bottom-[-35%] right-[-15%] h-[30rem] w-[30rem] bg-[radial-gradient(closest-side,rgba(224,133,74,.22),transparent)]" />
          <div className="grid-floor absolute inset-0 opacity-60" />
        </div>
        <Link href="/" className="enter inline-flex w-fit items-center gap-3 text-white/80 hover:text-white">
          <Image src="/brand/project-solution-mark.png" alt="" width={40} height={40} className="h-10 w-10 rounded-full bg-white p-1" />
          <span className="font-semibold">The Project Solution</span>
        </Link>
        <div>
          <p className="t-kicker enter enter-1 text-white/60">Control center</p>
          <h2 className="t-h1 enter enter-2 mt-5 max-w-md">Everything students ask for, <span className="em">in one place.</span></h2>
          <ul className="enter enter-3 mt-10 space-y-4 text-white/80">
            <li className="flex gap-3"><ClipboardList size={20} aria-hidden className="mt-0.5 shrink-0 text-white/50" />Answer project requests and contact messages</li>
            <li className="flex gap-3"><BarChart3 size={20} aria-hidden className="mt-0.5 shrink-0 text-white/50" />See which projects and pages students visit</li>
            <li className="flex gap-3"><ShieldCheck size={20} aria-hidden className="mt-0.5 shrink-0 text-white/50" />Private: only Google accounts the owner authorized can sign in</li>
          </ul>
        </div>
        <p className="enter enter-4 text-sm text-white/45">Administrator access only. Every sign-in is recorded.</p>
      </aside>

      <main className="relative flex flex-col justify-center overflow-hidden px-5 py-10 sm:px-10">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,rgba(167,139,250,.22),transparent)] lg:hidden" />
        <div className="relative mx-auto w-full max-w-sm">
          <Link href="/" className="mb-10 inline-flex min-h-10 items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={16} aria-hidden /> Back to the website</Link>
          <div className="enter rounded-3xl border border-white/70 bg-white/80 p-6 shadow-[0_20px_60px_-30px_rgba(40,30,90,.35)] backdrop-blur sm:p-8">
            <span aria-hidden className="grid h-12 w-12 place-items-center rounded-2xl bg-[linear-gradient(135deg,#ede9fe,#e0f2fe)] text-violet-800"><ShieldCheck size={22} /></span>
            <h1 className="enter enter-1 mt-5 font-display text-3xl font-semibold tracking-tight">Sign in to admin</h1>
            <p className="enter enter-1 mt-2 text-muted">Use the Google account the site owner authorized.</p>

            {notice && (
              <p role={notice.tone === "error" ? "alert" : "status"} id={notice.tone === "error" ? "login-error" : undefined}
                className={`mt-6 rounded-xl border px-4 py-3 text-sm ${notice.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-950" : notice.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-950" : "border-sky-200 bg-sky-50 text-sky-950"}`}>
                {notice.text}
              </p>
            )}

            <div className="enter enter-2 mt-7">
              {options === null && !optionsFailed ? (
                <div aria-busy="true" aria-label="Loading sign-in options" className="skeleton h-12 w-full rounded-xl" />
              ) : (
                <button type="button" onClick={continueWithGoogle} disabled={googleBusy || (options !== null && !googleReady)}
                  className="group relative flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 text-[0.95rem] font-medium text-slate-800 shadow-sm transition duration-200 hover:-translate-y-px hover:border-slate-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                  {googleBusy ? <Loader2 size={20} aria-hidden className="animate-spin text-slate-500" /> : <GoogleMark />}
                  {googleBusy ? "Opening Google…" : "Continue with Google"}
                </button>
              )}
              {options !== null && !googleReady && <p className="mt-2 text-xs text-muted">Google sign-in is not set up on this server yet.</p>}
              {optionsFailed && <p className="mt-2 text-xs text-amber-800">The admin service did not answer. Check that the backend is running.</p>}
            </div>

            {showPassword && (
              <div className="mt-6 border-t border-line/70 pt-4">
                <button type="button" onClick={() => setPasswordOpen((o) => !o)} aria-expanded={passwordOpen} aria-controls="password-signin"
                  className="flex min-h-10 w-full items-center justify-between rounded-lg text-sm text-muted hover:text-ink">
                  <span className="inline-flex items-center gap-2"><KeyRound size={15} aria-hidden /> Use a username and password instead</span>
                  <ChevronDown size={16} aria-hidden className={`transition-transform duration-200 ${passwordOpen ? "rotate-180" : ""}`} />
                </button>
                {passwordOpen && (
                  <form id="password-signin" onSubmit={submit} noValidate className="mt-3 space-y-4" aria-describedby={error ? "password-error" : undefined}>
                    <div>
                      <label className="label" htmlFor="username">Username</label>
                      <input ref={userRef} id="username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} className="field !min-h-12"
                        aria-invalid={!!fieldErr.username} aria-describedby={fieldErr.username ? "username-err" : undefined} />
                      {fieldErr.username && <p id="username-err" className="err mt-1.5">{fieldErr.username}</p>}
                    </div>
                    <div>
                      <label className="label" htmlFor="password">Password</label>
                      <div className="relative">
                        <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" className="field !min-h-12 pr-12"
                          aria-invalid={!!fieldErr.password} aria-describedby={[fieldErr.password ? "password-err" : "", caps ? "caps-note" : ""].filter(Boolean).join(" ") || undefined}
                          onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))} onBlur={() => setCaps(false)} />
                        <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"}
                          className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-paper-2 hover:text-ink">
                          {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                        </button>
                      </div>
                      {fieldErr.password && <p id="password-err" className="err mt-1.5">{fieldErr.password}</p>}
                      {caps && <p id="caps-note" className="mt-1.5 text-xs font-medium text-amber-800">Caps Lock is on.</p>}
                    </div>
                    {error && <p id="password-error" role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">{error}</p>}
                    <button className="btn btn-dark tap !min-h-12 w-full" disabled={busy}>
                      {busy ? <><Loader2 size={18} aria-hidden className="animate-spin" /> Signing in…</> : <>Sign in <ArrowRight size={18} aria-hidden /></>}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
          <p className="enter enter-3 mt-6 text-center text-xs leading-relaxed text-muted">
            Only accounts listed under Settings → Authorized accounts can sign in. Need access? Ask the site owner to add your Google email.
          </p>
        </div>
      </main>
    </div>
  );
}

/** Google's "G" logo (four-colour), as used on Google sign-in buttons. */
function GoogleMark() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 48 48" className="shrink-0">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

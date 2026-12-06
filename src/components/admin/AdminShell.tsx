"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, LogOut, Menu, Settings, X } from "lucide-react";
import NotificationBell from "./NotificationBell";
import CommandPalette from "./CommandPalette";
import { ADVANCED, PRIMARY, canOpen, canSee, titleFor, type AdminRole, type Destination } from "./destinations";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";

export type AdminSession = {
  username: string; displayName?: string; email?: string | null; role: AdminRole; roles: string[];
  passwordAccount?: boolean; primaryOwner?: boolean;
};
const LOGIN = "/admin/login";
export const ROLE_LABEL: Record<AdminRole, string> = { OWNER: "Owner", ADMIN: "Administrator", DEVELOPER: "Developer" };

const SessionContext = createContext<AdminSession | null>(null);
/** The signed-in account. For showing or hiding controls only: the API enforces every permission itself. */
export function useAdminSession() { return useContext(SessionContext); }

/** Where to send someone after signing in: only paths inside the admin area (never another site or the login page). */
export function safeNext(raw: string | null | undefined) {
  if (!raw || !raw.startsWith("/admin") || raw.startsWith("//") || raw.startsWith(LOGIN)) return "/admin";
  return raw;
}

/**
 * Admin area frame. Access is decided by Spring Security (every /admin API call needs a signed-in session with the
 * right role); this component only reflects it: no session → the login page, a 401 later on → "session ended",
 * a page the role cannot use → a page it can.
 */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const isLogin = pathname === LOGIN;
  const [session, setSession] = useState<AdminSession | null | undefined>(undefined);
  const [nav, setNav] = useState(false);

  const toLogin = useCallback((reason?: "expired" | "signedOut") => {
    qc.clear(); // drop every cached admin record from memory
    const here = window.location.pathname + window.location.search;
    const params = new URLSearchParams();
    if (reason) params.set(reason, "1");
    if (reason !== "signedOut" && here !== "/admin" && !here.startsWith(LOGIN)) params.set("next", here);
    router.replace(`${LOGIN}${params.size ? `?${params}` : ""}`);
  }, [qc, router]);

  // Who is signed in (skipped on the login page itself, which checks on its own). Re-read on navigation, so a role
  // the owner changed shows up in the menu without signing out.
  useEffect(() => {
    if (isLogin) { setSession(undefined); return; }
    let live = true;
    api.get<AdminSession>(E.session, { timeoutMs: 8000 }).then((r) => {
      if (!live) return;
      if (r.ok) setSession((s) => (s && s.role === r.data.role && s.username === r.data.username ? s : r.data));
      else if (r.status === 401 || r.status === 403) toLogin(); // keep the skeleton while redirecting
      else setSession((s) => s ?? null);
    });
    return () => { live = false; };
  }, [isLogin, toLogin, pathname]);

  // A session can end while the page is open (timeout, sign-out elsewhere, access revoked). Any admin request that
  // comes back 401, or a check when the tab regains focus, sends the person to sign in again instead of showing errors.
  useEffect(() => {
    if (isLogin || !session) return;
    const is401 = (error: unknown) => (error as { status?: number } | null)?.status === 401;
    if (qc.getQueryCache().getAll().some((q) => is401(q.state.error))) { toLogin("expired"); return; }
    const unsub = qc.getQueryCache().subscribe((e) => { if (e.type === "updated" && is401(e.query.state.error)) toLogin("expired"); });
    const onFocus = () => api.get(E.session, { timeoutMs: 6000 }).then((r) => { if (r.status === 401) toLogin("expired"); });
    window.addEventListener("focus", onFocus);
    return () => { unsub(); window.removeEventListener("focus", onFocus); };
  }, [isLogin, session, qc, toLogin]);

  useEffect(() => setNav(false), [pathname]);

  // A page this role cannot use (for example a developer opening the dashboard): go to one it can.
  const allowed = !session || canOpen(pathname, session.role);
  useEffect(() => {
    if (session && !allowed) router.replace(session.role === "DEVELOPER" ? "/admin/developer" : "/admin");
  }, [session, allowed, router]);

  if (isLogin) return <>{children}</>;
  if (session === undefined || !allowed) return <ShellSkeleton />;
  if (session === null)
    return (
      <div role="alert" className="grid min-h-dvh place-items-center bg-paper p-6 text-center">
        <div><p className="text-lg font-semibold">The admin service could not be reached.</p>
          <p className="mt-1 text-sm text-muted">Check that the backend is running, then try again.</p>
          <div className="mt-5 flex justify-center gap-2"><button className="btn btn-dark !min-h-11" onClick={() => window.location.reload()}>Try again</button><Link className="btn btn-ghost !min-h-11" href={LOGIN}>Sign in</Link></div></div>
      </div>
    );

  async function signOut() {
    await api.post(E.logout);
    toLogin("signedOut");
  }

  const role = session.role;
  const name = session.displayName || session.username;
  const current = titleFor(pathname);
  const advanced = ADVANCED.filter((d) => canSee(d, role));
  const advancedOpen = advanced.some((d) => d.href === pathname);
  const sections = (["Daily work", "Website", "Account"] as const).filter((s) => PRIMARY.some((d) => d.section === s && canSee(d, role)));
  const link = (d: Destination) => {
    const Icon = d.icon;
    const on = pathname === d.href || (d.href !== "/admin" && pathname.startsWith(d.href + "/"));
    return (
      <Link key={d.href} href={d.href} aria-current={on ? "page" : undefined}
        className={`group flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors ${on ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white"}`}>
        {Icon && <Icon size={16} aria-hidden className="transition-transform duration-300 group-hover:scale-110" />}{d.label}
      </Link>
    );
  };

  return (
    <div className="min-h-dvh bg-[#eef0f4] lg:grid lg:grid-cols-[16rem_1fr]">
      <header className="sticky top-0 z-40 flex items-center justify-between bg-navy p-3 text-white lg:hidden">
        <div className="flex items-center gap-3"><span className="brand-logo-surface rounded-lg p-1"><Image src="/brand/project-solution-logo.jpeg" alt="Project Solution" width={374} height={218} loading="eager" className="h-auto w-24" /></span><span className="font-semibold">Admin</span></div>
        <button aria-label={nav ? "Close menu" : "Open menu"} aria-expanded={nav} aria-controls="admin-sidebar" onClick={() => setNav(!nav)} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-white/10">{nav ? <X /> : <Menu />}</button>
      </header>
      <aside id="admin-sidebar" className={`${nav ? "block" : "hidden"} on-dark overflow-y-auto bg-navy p-4 text-white lg:sticky lg:top-0 lg:block lg:h-dvh`}>
        <span className="brand-logo-surface mb-5 ml-2 hidden rounded-xl px-2 py-1.5 lg:inline-flex"><Image src="/brand/project-solution-logo.jpeg" alt="Project Solution" width={374} height={218} loading="eager" className="h-auto w-40" /></span>
        <nav aria-label="Admin" className="space-y-1">
          {sections.map((s, i) => (
            <div key={s} className={i ? "pt-3" : undefined}>
              {(i > 0 || s !== "Daily work") && <p className="px-3 pb-1 pt-1 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-white/40">{s}</p>}
              <div className="space-y-1">{PRIMARY.filter((d) => d.section === s && canSee(d, role)).map(link)}</div>
            </div>
          ))}
          {advanced.length > 0 && (
            <details className="group pt-4" open={advancedOpen}>
              <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between rounded-lg px-3 text-sm text-white/60 hover:bg-white/10 hover:text-white">Advanced tools <ChevronDown size={15} className="transition-transform group-open:rotate-180" aria-hidden /></summary>
              <div className="space-y-1 pt-1">{advanced.map(link)}</div>
            </details>
          )}
        </nav>
        <div className="mt-6 border-t border-white/15 px-3 pt-4 text-sm">
          <p className="truncate text-white/80">{name}</p>
          <p className="truncate text-xs text-white/45">{ROLE_LABEL[role] ?? "Administrator"}</p>
          <button className="mt-3 flex min-h-10 items-center gap-2 text-white/70 hover:text-white" onClick={signOut}><LogOut size={15} aria-hidden /> Sign out</button>
        </div>
      </aside>
      <div className="min-w-0">
        <div className="sticky top-[68px] z-30 flex items-center gap-3 border-b border-line/70 bg-[#eef0f4]/90 px-4 py-2 backdrop-blur lg:top-0 md:px-8">
          <p className="min-w-0 flex-1 truncate text-sm text-muted"><span className="hidden sm:inline">Admin / </span><span className="font-medium text-ink">{current.label}</span></p>
          <CommandPalette role={role} />
          {role !== "DEVELOPER" && <NotificationBell />}
          <Link href="/admin/settings" title="Settings and your account" className="hidden min-h-10 items-center gap-2 rounded-xl px-2 text-sm text-ink-2 hover:bg-white md:flex">
            <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-navy text-xs font-semibold uppercase text-white">{name.slice(0, 2)}</span>
            <span className="max-w-[10rem] truncate">{name}</span><Settings size={15} aria-hidden className="text-muted" />
          </Link>
        </div>
        <main className="min-w-0 p-4 md:p-8"><SessionContext.Provider value={session}>{children}</SessionContext.Provider></main>
      </div>
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div aria-busy="true" aria-label="Checking your session" className="min-h-dvh bg-[#eef0f4] lg:grid lg:grid-cols-[16rem_1fr]">
      <div className="hidden bg-navy lg:block" />
      <div className="space-y-4 p-8"><div className="skeleton h-8 w-56 rounded-lg" /><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div><div className="skeleton h-64 rounded-2xl" /></div>
    </div>
  );
}

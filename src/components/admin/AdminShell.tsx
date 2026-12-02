"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { BarChart3, Database, LayoutDashboard, LogOut, Menu, Radio, X } from "lucide-react";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { ADMIN_MODULES } from "./modules";

type Session = { username: string; roles: string[] };

/**
 * Auth guard that uses the EXISTING Spring Security session (cookie). We never invent a second auth system:
 * /auth/me tells us who is signed in; /auth/login and /auth/logout are the backend's own endpoints.
 */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const [nav, setNav] = useState(false);

  useEffect(() => {
    api.get(E.csrf, { timeoutMs: 6000 }).then(() => api.get<Session>(E.session, { timeoutMs: 6000 })).then((r) => setSession(r.ok ? r.data : null));
  }, []);
  useEffect(() => setNav(false), [pathname]);

  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(null);
    const fd = new FormData(e.currentTarget);
    const r = await api.post<Session>(E.login, { username: fd.get("username"), password: fd.get("password"), otp: fd.get("otp") || undefined });
    if (!r.ok) return setErr(r.status === 401 || r.status === 403 ? "Invalid credentials." : r.error);
    const s = await api.get<Session>(E.session);
    setSession(s.ok ? s.data : null);
  }

  if (session === undefined) return <div className="grid min-h-dvh place-items-center text-slate-soft">Checking session…</div>;

  if (!session)
    return (
      <div className="grid min-h-dvh place-items-center bg-paper p-4">
        <form onSubmit={login} className="w-full max-w-sm rounded-2xl border hairline bg-ivory p-8">
          <span className="brand-logo-surface mb-6 rounded-xl px-2 py-1.5">
            <Image src="/brand/project-solution-logo.jpeg" alt="Project Solution" width={374} height={218} loading="eager" className="h-auto w-40" />
          </span>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-slate-soft">Administration</p>
          <h1 className="mt-2 text-3xl">Sign in</h1>
          <div className="mt-6 space-y-4">
            <div><label className="label" htmlFor="username">Username</label><input id="username" name="username" autoComplete="username" required className="field" /></div>
            <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className="field" /></div>
            <div><label className="label" htmlFor="otp">Authenticator code (if enabled)</label><input id="otp" name="otp" inputMode="numeric" autoComplete="one-time-code" className="field" /></div>
          </div>
          {err && <p role="alert" className="err mt-4">{err}</p>}
          <button className="btn btn-dark mt-6 w-full">Sign in</button>
        </form>
      </div>
    );

  const groups = [...new Set(ADMIN_MODULES.map((m) => m.group))];
  const link = (href: string, label: string, Icon?: typeof Database) => (
    <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={`flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm ${pathname === href ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white"}`}>{Icon && <Icon size={16} aria-hidden />}{label}</Link>
  );

  return (
    <div className="min-h-dvh bg-[#eef0f4] lg:grid lg:grid-cols-[16rem_1fr]">
      <header className="flex items-center justify-between bg-navy p-3 text-white lg:hidden">
        <div className="flex items-center gap-3"><span className="brand-logo-surface rounded-lg p-1"><Image src="/brand/project-solution-logo.jpeg" alt="Project Solution" width={374} height={218} loading="eager" className="h-auto w-24" /></span><span className="font-semibold">Admin</span></div>
        <button aria-label={nav ? "Close menu" : "Open menu"} aria-expanded={nav} onClick={() => setNav(!nav)} className="grid h-11 w-11 place-items-center">{nav ? <X /> : <Menu />}</button>
      </header>
      <aside className={`${nav ? "block" : "hidden"} on-dark overflow-y-auto bg-navy p-4 text-white lg:sticky lg:top-0 lg:block lg:h-dvh`}>
        <span className="brand-logo-surface mb-5 ml-2 hidden rounded-xl px-2 py-1.5 lg:inline-flex"><Image src="/brand/project-solution-logo.jpeg" alt="Project Solution" width={374} height={218} loading="eager" className="h-auto w-40" /></span>
        <nav aria-label="Admin" className="space-y-1">
          {link("/admin", "Overview", LayoutDashboard)}
          {link("/admin/visitors", "Live visitors", Radio)}
          {link("/admin/analytics", "Analytics", BarChart3)}
          {link("/admin/database", "Database explorer", Database)}
          {groups.map((g) => (
            <div key={g} className="pt-4"><p className="px-3 pb-1 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-white/40">{g}</p>{ADMIN_MODULES.filter((m) => m.group === g).map((m) => link(`/admin/${m.slug}`, m.label))}</div>
          ))}
        </nav>
        <div className="mt-6 border-t border-white/15 px-3 pt-4 text-sm">
          <p className="truncate text-white/80">{session.username}</p>
          <p className="truncate text-xs text-white/45">{session.roles?.join(", ")}</p>
          <button className="mt-3 flex items-center gap-2 text-white/70 hover:text-white" onClick={async () => { await api.post(E.logout); setSession(null); }}><LogOut size={15} /> Sign out</button>
        </div>
      </aside>
      <main className="min-w-0 p-4 md:p-8">{children}</main>
    </div>
  );
}

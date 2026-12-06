"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, Eye, EyeOff, KeyRound, PenSquare, ShieldCheck, UserRound, Wrench } from "lucide-react";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { ROLE_LABEL, useAdminSession } from "@/components/admin/AdminShell";
import { PageHead, Toast, unwrap, useFlash } from "@/components/admin/ui";

const MIN = 14;

/** Settings: links to the areas each role may change, and the signed-in account's own details. */
export default function SettingsPage() {
  const me = useAdminSession();
  const [toast, setToast] = useState<string | null>(null); const [tone, setTone] = useState<"ok" | "error">("ok"); const flash = useFlash();
  const say = (m: string, t: "ok" | "error" = "ok") => { setTone(t); flash(setToast, m); };
  if (!me) return null;
  const cards = [
    me.role === "OWNER" && { href: "/admin/settings/accounts", icon: ShieldCheck, title: "Authorized accounts", text: "Choose which Google accounts can open this panel, give each one a role, or revoke access." },
    me.role !== "DEVELOPER" && { href: "/admin/site-content", icon: PenSquare, title: "Website content", text: "Homepage text, announcements, FAQs, reviews, contact and WhatsApp details." },
    { href: "/admin/developer", icon: Wrench, title: "Developer tools", text: "Service health, database migrations and sign-in configuration. No customer data." },
  ].filter(Boolean) as { href: string; icon: typeof ShieldCheck; title: string; text: string }[];

  return (
    <section>
      <PageHead title="Settings" lead="Access to this panel, website settings and your own account." />
      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ href, icon: Icon, title, text }) => (
          <Link key={href} href={href} className="group rounded-2xl bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[linear-gradient(135deg,#ede9fe,#e0f2fe)] text-violet-800"><Icon size={19} aria-hidden /></span>
            <h2 className="mt-4 flex items-center gap-2 font-semibold">{title} <ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></h2>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <div className="rounded-2xl bg-white p-5">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><UserRound size={18} aria-hidden /> Your account</h2>
          <dl className="mt-4 grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
            <dt className="text-muted">Name</dt><dd>{me.displayName || me.username}</dd>
            <dt className="text-muted">Signed in as</dt><dd className="break-all">{me.email || me.username}</dd>
            <dt className="text-muted">Role</dt><dd>{ROLE_LABEL[me.role]}{me.primaryOwner ? " (primary owner)" : ""}</dd>
            <dt className="text-muted">Sign-in method</dt><dd>{me.passwordAccount ? "Username and password" : "Google"}</dd>
          </dl>
          {!me.passwordAccount && <p className="mt-4 text-sm text-muted">Your password and two-step verification are managed by Google in your Google Account settings.</p>}
        </div>
        {me.passwordAccount && <ChangeOwnPassword onDone={say} />}
      </div>
      <Toast message={toast} tone={tone} />
    </section>
  );
}

function PasswordField({ id, label, value, onChange, hint, autoComplete }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} type={show ? "text" : "password"} className="field pr-12 font-mono" value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} aria-describedby={hint ? `${id}-hint` : undefined} />
        <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-paper-2">{show ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}</button>
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function ChangeOwnPassword({ onDone }: { onDone: (m: string, t?: "ok" | "error") => void }) {
  const [current, setCurrent] = useState(""); const [next, setNext] = useState(""); const [again, setAgain] = useState("");
  const mismatch = again.length > 0 && again !== next;
  const change = useMutation({
    mutationFn: () => unwrap(api.post(E.ownPassword, { currentPassword: current, newPassword: next })),
    onSuccess: () => { onDone("Your password has been changed."); setCurrent(""); setNext(""); setAgain(""); },
    onError: (e) => onDone(`Not changed: ${(e as Error).message}`, "error"),
  });
  const ready = current && next.length >= MIN && next === again;
  return (
    <form id="password" className="scroll-mt-24 rounded-2xl bg-white p-5" onSubmit={(e: FormEvent) => { e.preventDefault(); if (ready) change.mutate(); }}>
      <h2 className="flex items-center gap-2 text-lg font-semibold"><KeyRound size={18} aria-hidden /> Change your password</h2>
      <div className="mt-4 space-y-4">
        <PasswordField id="cur-password" label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />
        <PasswordField id="next-password" label="New password" value={next} onChange={setNext} autoComplete="new-password" hint={`At least ${MIN} characters, without your username.`} />
        <PasswordField id="again-password" label="New password again" value={again} onChange={setAgain} autoComplete="new-password" />
        {mismatch && <p className="err">The two new passwords are different.</p>}
      </div>
      <button className="btn btn-dark mt-5 !min-h-11 w-full" disabled={!ready || change.isPending}>{change.isPending ? "Saving…" : "Change password"}</button>
    </form>
  );
}

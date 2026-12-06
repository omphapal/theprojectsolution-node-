"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ShieldCheck, UserPlus } from "lucide-react";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { useAdminSession } from "@/components/admin/AdminShell";
import { Confirm, Help, PageHead, Problem, Toast, unwrap, useFlash, when } from "@/components/admin/ui";

type Role = "OWNER" | "ADMIN" | "DEVELOPER";
type Account = {
  id: number; email: string | null; username: string; displayName: string; role: Role; enabled: boolean;
  createdAt: string | null; lastLoginAt: string | null; addedBy: string | null; primaryOwner: boolean; you: boolean;
  googleLinked: boolean; passwordSignIn: boolean;
};
type List = { items: Account[]; ownerConfigured: boolean };
type Pending = { kind: "disable" | "enable" | "remove" | "role"; account: Account; role?: Role } | null;

const ROLE_INFO: Record<Role, { label: string; cls: string; text: string }> = {
  OWNER: { label: "Owner", cls: "bg-violet-100 text-violet-900", text: "Everything, including this page." },
  ADMIN: { label: "Admin", cls: "bg-sky-100 text-sky-900", text: "Website, projects, requests, students, messages, reviews and analytics. Not account management." },
  DEVELOPER: { label: "Developer", cls: "bg-amber-100 text-amber-900", text: "Developer tools only: service health and technical status. No customer information." },
};

/** Settings → Authorized accounts. Only the owner sees this page; the API refuses everyone else (403). */
export default function AuthorizedAccountsPage() {
  const me = useAdminSession();
  const qc = useQueryClient();
  const [toast, setToast] = useState<string | null>(null); const [tone, setTone] = useState<"ok" | "error">("ok"); const flash = useFlash();
  const say = (m: string, t: "ok" | "error" = "ok") => { setTone(t); flash(setToast, m); };
  const [pending, setPending] = useState<Pending>(null);
  const list = useQuery({ queryKey: ["admin", "accounts"], queryFn: () => unwrap(api.get<List>(E.accounts)), enabled: me?.role === "OWNER" });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "accounts"] });

  const act = useMutation({
    mutationFn: async (p: NonNullable<Pending>) => {
      if (p.kind === "remove") return unwrap(api.del(`${E.accounts}/${p.account.id}`));
      const body = p.kind === "role" ? { role: p.role } : { enabled: p.kind === "enable" };
      return unwrap(api.patch(`${E.accounts}/${p.account.id}`, body));
    },
    onSuccess: (_, p) => {
      setPending(null); refresh();
      const who = p.account.email ?? p.account.username;
      say(p.kind === "remove" ? `${who} was removed. Access ended immediately.`
        : p.kind === "disable" ? `${who} is disabled. Any open session has ended.`
        : p.kind === "enable" ? `${who} can sign in again.`
        : `${who} is now ${ROLE_INFO[p.role!].label}. The change applies on their next click.`);
    },
    onError: (e) => { setPending(null); say((e as Error).message, "error"); },
  });

  if (me && me.role !== "OWNER") return <Problem error={{ status: 403, message: "Only the owner can manage authorized accounts." }} what="open authorized accounts" />;

  return (
    <section>
      <Link href="/admin/settings" className="mb-3 inline-flex min-h-10 items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={15} aria-hidden /> Settings</Link>
      <PageHead title="Authorized accounts" lead="Google accounts that can open this admin panel. Nobody else can sign in, even with a Gmail address." />
      <Help>
        Add someone by their Google email and choose a role. They sign in with Continue with Google; no password is needed.
        Disabling or removing an account ends its open sessions on its next click. The primary owner comes from the server setting
        ADMIN_OWNER_EMAIL and cannot be changed here. Every change is recorded in the audit log.
      </Help>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.7fr_1fr]">
        <div className="min-w-0">
          {list.isError && <Problem error={list.error} what="load the authorized accounts" />}
          {list.isLoading && <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-16 rounded-xl" />)}</div>}
          {list.data && !list.data.ownerConfigured && (
            <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">ADMIN_OWNER_EMAIL is not set on the server, so there is no protected primary owner yet.</p>
          )}
          {list.data && (
            <div className="overflow-hidden rounded-2xl bg-white">
              <table className="rtable w-full text-sm">
                <thead className="bg-paper text-left text-xs uppercase tracking-wider text-muted">
                  <tr><th className="px-4 py-3 font-medium">Account</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Last sign-in</th><th className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {list.data.items.map((a) => {
                    const locked = a.primaryOwner || a.you;
                    return (
                      <tr key={a.id} className="transition-colors hover:bg-paper/60">
                        <td data-label="Account" className="px-4 py-3">
                          <p className="font-medium">{a.displayName}
                            {a.you && <span className="ml-2 rounded-full bg-navy px-2 py-0.5 text-[0.7rem] text-white">You</span>}
                            {a.primaryOwner && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[0.7rem] text-violet-900"><ShieldCheck size={11} aria-hidden /> Protected</span>}
                          </p>
                          <p className="break-all text-xs text-muted">{a.email ?? a.username}{a.passwordSignIn && !a.email ? " · password sign-in" : ""}</p>
                          <p className="text-xs text-muted">Added {a.createdAt ? when(a.createdAt) : "—"}{a.addedBy ? ` by ${a.addedBy}` : ""}</p>
                        </td>
                        <td data-label="Role" className="px-4 py-3">
                          {locked || a.role === "OWNER" ? (
                            <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${ROLE_INFO[a.role].cls}`}>{ROLE_INFO[a.role].label}</span>
                          ) : (
                            <select aria-label={`Role for ${a.email ?? a.username}`} className="field !min-h-9 !w-auto !py-1 text-sm" value={a.role}
                              onChange={(e) => setPending({ kind: "role", account: a, role: e.target.value as Role })}>
                              <option value="ADMIN">Admin</option><option value="DEVELOPER">Developer</option>
                            </select>
                          )}
                        </td>
                        <td data-label="Status" className="px-4 py-3"><span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${a.enabled ? "bg-emerald-100 text-emerald-900" : "bg-paper-2 text-muted"}`}>{a.enabled ? "Active" : "Disabled"}</span></td>
                        <td data-label="Last sign-in" className="px-4 py-3 text-muted">{a.lastLoginAt ? when(a.lastLoginAt) : "Never"}</td>
                        <td data-label="Actions" className="px-4 py-3 text-right">
                          {!locked && a.role !== "OWNER" && (
                            <span className="inline-flex flex-wrap justify-end gap-2">
                              <button type="button" className={`btn btn-sm ${a.enabled ? "btn-ghost" : "btn-dark"}`} onClick={() => setPending({ kind: a.enabled ? "disable" : "enable", account: a })}>{a.enabled ? "Disable" : "Enable"}</button>
                              <button type="button" className="btn btn-ghost btn-sm text-red-800" onClick={() => setPending({ kind: "remove", account: a })}>Remove</button>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
            {(["OWNER", "ADMIN", "DEVELOPER"] as Role[]).map((r) => (
              <li key={r} className="rounded-xl bg-white p-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ROLE_INFO[r].cls}`}>{ROLE_INFO[r].label}</span><p className="mt-1.5 text-xs text-muted">{ROLE_INFO[r].text}</p></li>
            ))}
          </ul>
        </div>
        <AddAccount onDone={(m, t) => { refresh(); say(m, t); }} />
      </div>

      <Confirm open={!!pending} danger={pending?.kind === "remove" || pending?.kind === "disable"}
        title={!pending ? "" : pending.kind === "remove" ? `Remove ${pending.account.email ?? pending.account.username}?`
          : pending.kind === "disable" ? `Disable ${pending.account.email ?? pending.account.username}?`
          : pending.kind === "enable" ? `Enable ${pending.account.email ?? pending.account.username}?`
          : `Make ${pending.account.email ?? pending.account.username} ${ROLE_INFO[pending.role!].label}?`}
        confirmLabel={!pending ? "" : pending.kind === "remove" ? "Remove access" : pending.kind === "disable" ? "Disable account" : pending.kind === "enable" ? "Enable account" : "Change role"}
        busy={act.isPending} onCancel={() => setPending(null)} onConfirm={() => pending && act.mutate(pending)}>
        {pending?.kind === "remove" && "Access ends immediately, including any open session. The account's history stays in the audit log, and you can add the email again later."}
        {pending?.kind === "disable" && "They are signed out on their next click and cannot sign in until you enable the account again."}
        {pending?.kind === "enable" && "They will be able to sign in with Continue with Google."}
        {pending?.kind === "role" && ROLE_INFO[pending.role!].text}
      </Confirm>
      <Toast message={toast} tone={tone} />
    </section>
  );
}

function AddAccount({ onDone }: { onDone: (m: string, t?: "ok" | "error") => void }) {
  const [email, setEmail] = useState(""); const [name, setName] = useState(""); const [role, setRole] = useState<Role>("ADMIN");
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.trim().length <= 80;
  const add = useMutation({
    mutationFn: () => unwrap(api.post<Account>(E.accounts, { email: email.trim(), role, displayName: name.trim() || undefined })),
    onSuccess: (a) => { onDone(`${a.email} can now sign in as ${ROLE_INFO[a.role].label}.`); setEmail(""); setName(""); setRole("ADMIN"); },
    onError: (e) => onDone(`Not added: ${(e as Error).message}`, "error"),
  });
  return (
    <form className="h-fit rounded-2xl bg-white p-5" onSubmit={(e: FormEvent) => { e.preventDefault(); if (valid) add.mutate(); }}>
      <h2 className="flex items-center gap-2 text-lg font-semibold"><UserPlus size={18} aria-hidden /> Add an account</h2>
      <div className="mt-4 space-y-4">
        <div>
          <label className="label" htmlFor="acc-email">Google email</label>
          <input id="acc-email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={80} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="acc-email-hint" />
          <p id="acc-email-hint" className="mt-1 text-xs text-muted">The exact address they use with Google.</p>
        </div>
        <div><label className="label" htmlFor="acc-name">Name <span className="font-normal text-muted">(optional)</span></label><input id="acc-name" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={160} autoComplete="off" /></div>
        <fieldset>
          <legend className="label">Role</legend>
          <div className="space-y-2">
            {(["ADMIN", "DEVELOPER"] as Role[]).map((r) => (
              <label key={r} className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-sm transition-colors ${role === r ? "border-violet-300 bg-violet-50/60" : "border-line hover:bg-paper"}`}>
                <input type="radio" name="acc-role" value={r} checked={role === r} onChange={() => setRole(r)} className="mt-0.5" />
                <span><span className="font-medium">{ROLE_INFO[r].label}</span><span className="block text-xs text-muted">{ROLE_INFO[r].text}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <button className="btn btn-dark mt-5 !min-h-11 w-full" disabled={!valid || add.isPending}>{add.isPending ? "Adding…" : "Authorize account"}</button>
    </form>
  );
}

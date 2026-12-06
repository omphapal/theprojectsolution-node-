"use client";
import { useQuery } from "@tanstack/react-query";
import { HardDriveDownload, KeyRound, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { fmt } from "@/components/admin/charts";
import { Empty, Help, PageHead, Problem, unwrap, when } from "@/components/admin/ui";
import { OpsAlerts, type OpsAlert } from "@/components/admin/OpsAlerts";

type Overview = {
  checkedAt: string;
  rateLimits: {
    enabled: boolean; refusedLastHour: number; refused24h: number; refusedSinceStart: Record<string, number>; since: string;
    byRule: Record<string, number>; topNetworks: { network: string; refused: number }[];
    limits: { rule: string; method: string; path: string; limit: number; windowSeconds: number }[];
  };
  recentRefused: { at: string; rule: string; path: string; network: string }[];
  signIns: { refusedLastHour: number; refused24h: number; successful24h: number };
  signInActivity: { at: string; action: string; account?: string | null; actor?: string | null }[];
  backup: { state: "OK" | "STALE" | "FAILED" | "MISSING" | "NOT_CONFIGURED"; finishedAt?: string; message?: string; sizeBytes?: number; offsite?: string; encrypted?: boolean };
  alerts: OpsAlert[];
};

const ACTION: Record<string, { label: string; bad: boolean }> = {
  LOGIN: { label: "Signed in (password)", bad: false },
  LOGIN_GOOGLE: { label: "Signed in (Google)", bad: false },
  LOGOUT: { label: "Signed out", bad: false },
  LOGIN_FAILED: { label: "Wrong password", bad: true },
  LOGIN_DENIED: { label: "Google account not authorized", bad: true },
  LOGIN_DENIED_GOOGLE_TOKEN: { label: "Google sign-in rejected", bad: true },
};
const BACKUP: Record<Overview["backup"]["state"], string> = {
  OK: "Last backup succeeded",
  STALE: "No recent successful backup",
  FAILED: "Last backup failed",
  MISSING: "No backup has run yet",
  NOT_CONFIGURED: "Backups are not monitored on this server",
};
const per = (s: number) => (s % 3600 === 0 ? `${s / 3600} h` : s % 60 === 0 ? `${s / 60} min` : `${s} s`);
const size = (b?: number) => (b === undefined ? "" : b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${(b / 1e6).toFixed(1)} MB`);

/**
 * Security for owners and admins: what the rate limits refused (client network only, never a full address),
 * admin sign-in activity, and backup health. Everything is read from the running API and the audit log.
 */
export default function SecurityPage() {
  const q = useQuery({ queryKey: ["admin", "security"], queryFn: () => unwrap(api.get<Overview>(E.securityOverview)), refetchInterval: 30_000 });
  const s = q.data;
  return (
    <section>
      <PageHead title="Security" lead="Blocked requests, admin sign-ins and backups."
        actions={<button type="button" className="btn btn-ghost !min-h-10" onClick={() => q.refetch()} disabled={q.isFetching}><RefreshCw size={15} aria-hidden className={q.isFetching ? "animate-spin" : ""} /> Refresh</button>} />
      <Help>Rate-limit counts are kept in memory and start again when the API restarts. Addresses are shown as networks (for example 203.0.113.0/24) so no individual visitor is identified. Large attacks are stopped earlier by Cloudflare, when it is set up; see docs/SECURITY_OPERATIONS.md.</Help>
      {q.isError && <Problem error={q.error} what="load the security overview" />}
      {q.isLoading && <div className="mt-6 grid gap-4 md:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-32 rounded-2xl" />)}</div>}
      {s && (
        <>
          <OpsAlerts alerts={s.alerts} />
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <Stat icon={ShieldAlert} title="Requests refused" value={s.rateLimits.refusedLastHour} hint={`last hour · ${fmt(s.rateLimits.refused24h)} in 24 h${s.rateLimits.enabled ? "" : " · rate limits are OFF"}`} />
            <Stat icon={KeyRound} title="Refused sign-ins" value={s.signIns.refusedLastHour} hint={`last hour · ${fmt(s.signIns.refused24h)} in 24 h · ${fmt(s.signIns.successful24h)} successful in 24 h`} />
            <div className="rounded-2xl bg-white p-5">
              <h2 className="flex items-center gap-2 font-semibold"><HardDriveDownload size={17} aria-hidden /> Backups</h2>
              <p className={`mt-3 text-sm font-medium ${s.backup.state === "OK" ? "text-emerald-800" : "text-red-800"}`}>{BACKUP[s.backup.state]}</p>
              {s.backup.finishedAt && <p className="mt-1 text-xs text-muted">{when(s.backup.finishedAt)} · {size(s.backup.sizeBytes)}{s.backup.encrypted ? " · encrypted" : ""}{s.backup.offsite ? ` · off-site: ${s.backup.offsite}` : ""}</p>}
              {s.backup.state !== "OK" && s.backup.message && <p className="mt-1 text-xs text-muted">{s.backup.message}</p>}
            </div>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Panel title="Refused by rule (24 h)">
              {Object.keys(s.rateLimits.byRule).length === 0 ? <Empty title="Nothing refused">No request has hit a rate limit in the last 24 hours.</Empty> : (
                <ul className="divide-y divide-line text-sm">{Object.entries(s.rateLimits.byRule).sort((a, b) => b[1] - a[1]).map(([rule, n]) => <li key={rule} className="flex justify-between px-4 py-2"><span>{rule}</span><strong>{fmt(n)}</strong></li>)}</ul>
              )}
            </Panel>
            <Panel title="Most refused networks (24 h)">
              {s.rateLimits.topNetworks.length === 0 ? <Empty title="None" /> : (
                <ul className="divide-y divide-line text-sm">{s.rateLimits.topNetworks.map((n) => <li key={n.network} className="flex justify-between px-4 py-2"><code>{n.network}</code><strong>{fmt(n.refused)}</strong></li>)}</ul>
              )}
            </Panel>
          </div>

          <Panel title="Admin sign-in activity (7 days)" className="mt-6">
            {s.signInActivity.length === 0 ? <Empty title="No sign-in activity" /> : (
              <table className="rtable w-full text-sm">
                <thead className="bg-paper text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-2 font-medium">When</th><th className="px-4 py-2 font-medium">What</th><th className="px-4 py-2 font-medium">Account</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {s.signInActivity.map((r, i) => {
                    const a = ACTION[r.action] ?? { label: r.action, bad: false };
                    return (
                      <tr key={`${r.at}-${i}`}>
                        <td data-label="When" className="px-4 py-2 text-muted">{when(r.at)}</td>
                        <td data-label="What" className={`px-4 py-2 ${a.bad ? "text-red-800" : ""}`}>{a.label}</td>
                        <td data-label="Account" className="break-all px-4 py-2">{r.account || r.actor || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Panel>

          <Panel title="Recently refused requests" className="mt-6">
            {s.recentRefused.length === 0 ? <Empty title="None since the API started" /> : (
              <table className="rtable w-full text-sm">
                <thead className="bg-paper text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-2 font-medium">When</th><th className="px-4 py-2 font-medium">Rule</th><th className="px-4 py-2 font-medium">Path</th><th className="px-4 py-2 font-medium">Network</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {s.recentRefused.map((e, i) => (
                    <tr key={`${e.at}-${i}`}>
                      <td data-label="When" className="px-4 py-2 text-muted">{when(e.at)}</td>
                      <td data-label="Rule" className="px-4 py-2">{e.rule}</td>
                      <td data-label="Path" className="px-4 py-2 font-mono text-xs">{e.path}</td>
                      <td data-label="Network" className="px-4 py-2 font-mono text-xs">{e.network}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>

          <details className="mt-6 rounded-2xl bg-white p-4 text-sm">
            <summary className="cursor-pointer font-semibold"><ShieldCheck size={15} aria-hidden className="mr-1 inline" /> Current limits</summary>
            <ul className="mt-3 grid gap-1 sm:grid-cols-2">
              {s.rateLimits.limits.map((l) => <li key={l.rule}><code>{l.method} {l.path}</code>: {l.limit} per {per(l.windowSeconds)} per client</li>)}
            </ul>
            <p className="mt-2 text-xs text-muted">Change with RATE_LIMIT_OVERRIDES (for example <code>login=5/300</code>) and restart the API.</p>
          </details>
          <p className="mt-3 text-xs text-muted">Checked {when(s.checkedAt)}. Counting since {when(s.rateLimits.since)}. Refreshes every 30 seconds.</p>
        </>
      )}
    </section>
  );
}

function Stat({ icon: Icon, title, value, hint }: { icon: typeof ShieldAlert; title: string; value: number; hint: string }) {
  return (
    <div className="rounded-2xl bg-white p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Icon size={17} aria-hidden /> {title}</h2>
      <p className="mt-2 text-4xl font-semibold tracking-tight">{fmt(value)}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
}
function Panel({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-2xl bg-white ${className}`}><h2 className="px-4 pb-3 pt-4 font-semibold">{title}</h2>{children}</div>;
}

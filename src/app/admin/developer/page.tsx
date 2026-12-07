"use client";
import { useQuery } from "@tanstack/react-query";
import { Activity, CheckCircle2, Cpu, Database, HardDrive, KeyRound, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { Help, PageHead, Problem, unwrap, when } from "@/components/admin/ui";
import { OpsAlerts, type OpsAlert } from "@/components/admin/OpsAlerts";

type Status = {
  checkedAt: string;
  database: { status: "UP" | "DOWN"; responseMs?: number; problem?: string; migrations?: { version: string | null; description: string; installedOn: string; success: boolean }[] };
  runtime: { java?: string; node?: string; uptimeSeconds: number; processors: number; memoryUsedMb: number; memoryMaxMb: number };
  signIn: { googleConfigured: boolean; googleRedirectUri: string; ownerConfigured: boolean; passwordLogin: boolean };
  backup?: { state: string; finishedAt?: string; message?: string; sizeBytes?: number; offsite?: string; encrypted?: boolean };
  disk?: { state: string; freeMb?: number; totalMb?: number };
  rateLimits?: { enabled: boolean; refusedLastHour: number; refused24h: number; byRule: Record<string, number> };
  alerts?: OpsAlert[];
};

const uptime = (s: number) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return [d && `${d}d`, (d || h) && `${h}h`, `${m}m`].filter(Boolean).join(" "); };

/** Technical status for developers (and admins). The API returns no customer information here. */
export default function DeveloperToolsPage() {
  const q = useQuery({ queryKey: ["admin", "developer-status"], queryFn: () => unwrap(api.get<Status>(E.developerStatus)), refetchInterval: 30_000 });
  const s = q.data;
  return (
    <section>
      <PageHead title="Developer tools" lead="Service health, database migrations and sign-in configuration."
        actions={<button type="button" className="btn btn-ghost !min-h-10" onClick={() => q.refetch()} disabled={q.isFetching}><RefreshCw size={15} aria-hidden className={q.isFetching ? "animate-spin" : ""} /> Refresh</button>} />
      <Help>This page shows technical information only. Customer requests, messages, students and analytics are not available to the Developer role.</Help>
      {q.isError && <Problem error={q.error} what="load the technical status" />}
      {q.isLoading && <div className="mt-6 grid gap-4 md:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-32 rounded-2xl" />)}</div>}
      {s && (
        <>
          <OpsAlerts alerts={s.alerts} />
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <Card icon={Database} title="Database">
              <Ok ok={s.database.status === "UP"}>{s.database.status === "UP" ? `Connected (${s.database.responseMs} ms)` : `Unavailable${s.database.problem ? ` (${s.database.problem})` : ""}`}</Ok>
            </Card>
            <Card icon={Cpu} title="Runtime">
              <p className="text-sm">{s.runtime.node ? `Node.js ${s.runtime.node}` : `Java ${s.runtime.java}`} · up {uptime(s.runtime.uptimeSeconds)}</p>
              <p className="mt-1 text-sm text-muted">Memory {s.runtime.memoryUsedMb} / {s.runtime.memoryMaxMb} MB · {s.runtime.processors} CPU</p>
            </Card>
            <Card icon={KeyRound} title="Sign-in">
              <Ok ok={s.signIn.googleConfigured}>Google sign-in {s.signIn.googleConfigured ? "configured" : "not configured"}</Ok>
              <Ok ok={s.signIn.ownerConfigured}>Owner email {s.signIn.ownerConfigured ? "set" : "not set"}</Ok>
              <p className="mt-1 text-xs text-muted">Password sign-in {s.signIn.passwordLogin ? "on" : "off"}</p>
              <p className="mt-2 break-all text-xs text-muted">Redirect URI: <code>{s.signIn.googleRedirectUri}</code></p>
            </Card>
            {s.backup && (
              <Card icon={HardDrive} title="Backups">
                <Ok ok={s.backup.state === "OK"}>{({ OK: "Last backup succeeded", STALE: "No recent backup", FAILED: "Last backup failed", MISSING: "No backup recorded yet", NOT_CONFIGURED: "Not monitored (BACKUP_STATUS_FILE unset)" } as Record<string, string>)[s.backup.state] ?? s.backup.state}</Ok>
                {s.backup.finishedAt && <p className="text-xs text-muted">{when(s.backup.finishedAt)}{s.backup.sizeBytes ? ` · ${(s.backup.sizeBytes / 1e6).toFixed(1)} MB` : ""}{s.backup.encrypted ? " · encrypted" : ""}{s.backup.offsite ? ` · off-site ${s.backup.offsite}` : ""}</p>}
                {s.backup.state !== "OK" && s.backup.message && <p className="text-xs text-muted">{s.backup.message}</p>}
              </Card>
            )}
            {s.disk && (
              <Card icon={HardDrive} title="Upload storage disk">
                <Ok ok={s.disk.state === "OK"}>{s.disk.state === "OK" ? "Enough free space" : s.disk.state === "LOW" ? "Low on space" : "Unknown"}</Ok>
                {s.disk.freeMb !== undefined && <p className="text-xs text-muted">{(s.disk.freeMb / 1024).toFixed(1)} GB free of {((s.disk.totalMb ?? 0) / 1024).toFixed(1)} GB</p>}
              </Card>
            )}
            {s.rateLimits && (
              <Card icon={ShieldAlert} title="Rate limits">
                <Ok ok={s.rateLimits.enabled}>{s.rateLimits.enabled ? "On" : "Off"}</Ok>
                <p className="text-sm">{s.rateLimits.refusedLastHour} refused in the last hour · {s.rateLimits.refused24h} in 24 h</p>
                {Object.keys(s.rateLimits.byRule).length > 0 && <p className="text-xs text-muted">{Object.entries(s.rateLimits.byRule).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>}
              </Card>
            )}
          </div>
          <div className="mt-6 overflow-hidden rounded-2xl bg-white">
            <h2 className="flex items-center gap-2 px-4 pt-4 font-semibold"><Activity size={17} aria-hidden /> Database migrations</h2>
            <table className="rtable mt-3 w-full text-sm">
              <thead className="bg-paper text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-2 font-medium">Version</th><th className="px-4 py-2 font-medium">Description</th><th className="px-4 py-2 font-medium">Applied</th><th className="px-4 py-2 font-medium">Result</th></tr></thead>
              <tbody className="divide-y divide-line">
                {(s.database.migrations ?? []).map((m, i) => (
                  <tr key={`${m.version}-${i}`}>
                    <td data-label="Version" className="px-4 py-2 font-mono">{m.version ?? "—"}</td>
                    <td data-label="Description" className="px-4 py-2">{m.description}</td>
                    <td data-label="Applied" className="px-4 py-2 text-muted">{when(m.installedOn)}</td>
                    <td data-label="Result" className="px-4 py-2"><Ok ok={m.success}>{m.success ? "Applied" : "Failed"}</Ok></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted">Checked {when(s.checkedAt)}. Refreshes every 30 seconds.</p>
        </>
      )}
    </section>
  );
}

function Card({ icon: Icon, title, children }: { icon: typeof Database; title: string; children: React.ReactNode }) {
  return <div className="rounded-2xl bg-white p-5"><h2 className="flex items-center gap-2 font-semibold"><Icon size={17} aria-hidden /> {title}</h2><div className="mt-3 space-y-1">{children}</div></div>;
}
function Ok({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <p className={`flex items-center gap-1.5 text-sm ${ok ? "text-emerald-800" : "text-red-800"}`}>{ok ? <CheckCircle2 size={15} aria-hidden /> : <XCircle size={15} aria-hidden />}{children}</p>;
}

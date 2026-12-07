import { promises as fs } from "node:fs";
import path from "node:path";
import { config } from "../config/env";
import { db, num } from "../database/pool";
import { rateLimitSummary } from "../middleware/rateLimit";
import { instant } from "../utils/text";

/**
 * OpsHealthService: backup health (from the status file the backup job writes), free disk space for uploads,
 * refused requests (rate limits) and refused sign-ins. Everything is read from real sources; when a source is not
 * configured the result says so instead of guessing.
 *
 * On Hostinger Business there is no shell cron for mysqldump by default; BACKUP_STATUS_FILE stays unset unless a
 * backup job that writes it is set up (see docs/HOSTINGER_DEPLOYMENT.md), so the dashboard shows
 * BACKUP_NOT_CONFIGURED honestly.
 */

export type Alert = { level: string; code: string; title: string; message: string; link: string };

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;

/** OK | STALE | FAILED | MISSING (configured, no file yet) | NOT_CONFIGURED, plus the details of the last run. */
export async function backup(): Promise<Record<string, unknown>> {
  const o = config().ops;
  const file = o.backupStatusFile.trim();
  if (file === "") return { state: "NOT_CONFIGURED" };
  try {
    if (!(await fs.stat(file)).isFile()) return { state: "MISSING" };
  } catch {
    return { state: "MISSING" };
  }
  try {
    const s = JSON.parse(await fs.readFile(file, "utf8")) as Record<string, unknown>;
    const raw = String(s.finishedAt);
    if (!ISO_INSTANT.test(raw) || Number.isNaN(Date.parse(raw))) throw new Error("DateTimeParseException");
    const finished = new Date(raw);
    const success = s.status === "success";
    const stale = Math.floor((Date.now() - finished.getTime()) / 3_600_000) >= o.backupMaxAgeHours;
    return {
      state: !success ? "FAILED" : stale ? "STALE" : "OK", finishedAt: instant(finished), message: s.message ?? null,
      sizeBytes: s.sizeBytes ?? null, offsite: s.offsite ?? null, encrypted: s.encrypted ?? null, maxAgeHours: o.backupMaxAgeHours,
    };
  } catch (e) {
    const kind = e instanceof SyntaxError ? "JsonParseException" : (e as Error).message === "DateTimeParseException" ? "DateTimeParseException" : "IOException";
    return { state: "FAILED", message: `The backup status file could not be read (${kind}).` };
  }
}

export async function disk(): Promise<Record<string, unknown>> {
  let dir: string | null = path.resolve(config().storage.location);
  while (dir !== null) {
    try { await fs.access(dir); break; } catch { const up = path.dirname(dir); dir = up === dir ? null : up; }
  }
  if (dir === null) return { state: "UNKNOWN" };
  try {
    const s = await fs.statfs(dir);
    const total = s.blocks * s.bsize, free = s.bavail * s.bsize;
    const low = total > 0 && (free < 1024 ** 3 || free * 10 < total);
    return { state: low ? "LOW" : "OK", freeMb: Math.floor(free / 1024 ** 2), totalMb: Math.floor(total / 1024 ** 2) };
  } catch {
    return { state: "UNKNOWN" };
  }
}

/** Refused sign-ins (password failures, unauthorized Google accounts, rejected Google tokens) per window. */
export async function signIns(): Promise<{ refusedLastHour: number; refused24h: number; successful24h: number }> {
  const sql = "SELECT COUNT(*) FROM audit_logs WHERE action IN ('LOGIN_FAILED','LOGIN_DENIED','LOGIN_DENIED_GOOGLE_TOKEN') AND created_at >= ?";
  const d = db(), now = Date.now();
  const hour = num(await d.scalar(sql, [new Date(now - 3_600_000)]));
  const day = num(await d.scalar(sql, [new Date(now - 86_400_000)]));
  const ok = num(await d.scalar("SELECT COUNT(*) FROM audit_logs WHERE action IN ('LOGIN','LOGIN_GOOGLE') AND created_at >= ?", [new Date(now - 86_400_000)]));
  return { refusedLastHour: hour, refused24h: day, successful24h: ok };
}

const rank = (level: string) => (level === "critical" ? 0 : level === "warning" ? 1 : 2);

/** Actionable alerts for the dashboard, most severe first. Each links to where it can be dealt with. */
export async function alerts(includeSecurity: boolean): Promise<Alert[]> {
  const o = config().ops;
  const out: Alert[] = [];
  const b = await backup();
  switch (String(b.state)) {
    case "FAILED": out.push({ level: "critical", code: "BACKUP_FAILED", title: "The last backup failed", message: String(b.message ?? ""), link: "/admin/developer" }); break;
    case "STALE": out.push({ level: "critical", code: "BACKUP_STALE", title: "No successful backup recently",
      message: `The last successful backup finished at ${String(b.finishedAt)}, more than ${o.backupMaxAgeHours} hours ago.`, link: "/admin/developer" }); break;
    case "MISSING": out.push({ level: "warning", code: "BACKUP_MISSING", title: "No backup has run yet", message: "Backups are configured but no run has been recorded.", link: "/admin/developer" }); break;
    case "NOT_CONFIGURED": out.push({ level: "warning", code: "BACKUP_NOT_CONFIGURED", title: "Backups are not being monitored",
      message: "Set BACKUP_STATUS_FILE so the dashboard can confirm nightly backups (see docs/BACKUP_AND_RECOVERY.md).", link: "/admin/developer" }); break;
    default: break;
  }
  if (b.offsite === "failed")
    out.push({ level: "warning", code: "BACKUP_OFFSITE_FAILED", title: "Off-site backup copy failed", message: "The local backup is fine; the off-site copy did not upload.", link: "/admin/developer" });
  if ((await disk()).state === "LOW")
    out.push({ level: "critical", code: "DISK_LOW", title: "Disk space is low", message: "Uploads and backups may start failing. Free space or enlarge the disk.", link: "/admin/developer" });
  if (includeSecurity) {
    const refused = num((await rateLimitSummary()).refusedLastHour);
    if (refused >= o.alertRefusedPerHour)
      out.push({ level: "warning", code: "TRAFFIC_SPIKE", title: "Unusual traffic", message: `${refused} requests were refused by rate limits in the last hour.`, link: "/admin/security" });
    const denied = (await signIns()).refusedLastHour;
    if (denied >= o.alertDeniedSignInsPerHour)
      out.push({ level: "warning", code: "SIGN_IN_ABUSE", title: "Many refused sign-ins", message: `${denied} admin sign-in attempts were refused in the last hour.`, link: "/admin/security" });
  }
  return out.sort((x, y) => rank(x.level) - rank(y.level)); // stable, like List.sort
}

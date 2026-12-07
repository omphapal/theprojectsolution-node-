import { config } from "../config/env";
import { db } from "../database/pool";
import { Res, type Ctx } from "../http/context";
import { HttpError } from "../http/errors";
import type { Router } from "../http/router";
import { purgeOlderThan } from "../services/analytics";
import { NOTIFICATIONS_KEEP_DAYS } from "../services/audit";
import { purgeExpiredSessions } from "../services/sessions";
import { safeEqual } from "../utils/text";

/**
 * /actuator/health (Spring Boot Actuator, show-details: never) and /internal/cron, which replaces the @Scheduled jobs
 * (AnalyticsRetention 03:30 UTC, LeadRetention 03:45 UTC) plus the session and rate-limit clean-up that Spring kept in
 * memory. Hostinger Business has no always-on worker, so a Hostinger cron job calls this endpoint, e.g. daily:
 *
 *   curl -fsS -X POST -H "X-Cron-Key: $CRON_SECRET" https://theprojectsolution.in/api/v1/internal/cron/retention
 *
 * Every task is idempotent and works in batches under a time budget, so a cut-off run is simply finished by the next.
 */

const BUDGET_MS = 90_000; // well under typical proxy/request time limits

async function health() {
  try {
    await db().scalar("SELECT 1");
    return new Res(200, { status: "UP" }, { "Content-Type": "application/vnd.spring-boot.actuator.v3+json" });
  } catch {
    return new Res(503, { status: "DOWN" }, { "Content-Type": "application/vnd.spring-boot.actuator.v3+json" });
  }
}

function authorise(ctx: Ctx) {
  const secret = config().cronSecret;
  // Disabled unless a long secret is configured; the answer never says which part was wrong.
  if (secret.length < 24) throw new HttpError(404, "Not Found");
  const given = ctx.header("x-cron-key") ?? "";
  if (!safeEqual(given, secret)) throw new HttpError(404, "Not Found");
}

type TaskResult = Record<string, number | string | boolean>;

/** LeadRetention.purge: expired lead sessions, inactive leads (cascade), orphaned notes, old notifications. */
async function leadRetention(deadline: number): Promise<TaskResult> {
  const d = db();
  const sessions = (await d.update("DELETE FROM lead_sessions WHERE (revoked_at IS NOT NULL OR expires_at < CURRENT_TIMESTAMP(6)) AND last_used_at < ?",
    [new Date(Date.now() - 30 * 86_400_000)])).affectedRows;
  let leads = 0, complete = true;
  const days = config().leads.retentionDays;
  if (days > 0) {
    const cutoff = new Date(Date.now() - days * 86_400_000);
    let n: number;
    do {
      if (Date.now() > deadline) { complete = false; break; }
      n = (await d.update("DELETE FROM leads WHERE last_activity_at < ? LIMIT 1000", [cutoff])).affectedRows;
      leads += n;
    } while (n === 1000);
  }
  const notes = (await d.update(`DELETE n FROM admin_notes n LEFT JOIN project_interests i ON i.id = n.subject_id
      WHERE n.subject_type = 'PROJECT_INTEREST' AND i.id IS NULL`)).affectedRows;
  const notifications = (await d.update("DELETE FROM admin_notifications WHERE created_at < ?",
    [new Date(Date.now() - NOTIFICATIONS_KEEP_DAYS * 86_400_000)])).affectedRows;
  return { sessions, leads, notes, notifications, complete };
}

async function analyticsRetention(deadline: number): Promise<TaskResult> {
  const days = config().analytics.retentionDays;
  if (days <= 0) return { removed: 0, complete: true };
  const removed = await purgeOlderThan(new Date(Date.now() - days * 86_400_000), deadline);
  return { removed, complete: Date.now() <= deadline };
}

async function housekeeping(): Promise<TaskResult> {
  const d = db();
  const adminSessions = await purgeExpiredSessions(d);
  const now = Math.floor(Date.now() / 1000);
  const hits = (await d.update("DELETE FROM rate_limit_hits WHERE window_start < ?", [now - 7200])).affectedRows;
  const events = (await d.update("DELETE FROM security_events WHERE occurred_at < ?", [new Date(Date.now() - 24 * 3_600_000)])).affectedRows;
  return { adminSessions, rateLimitCounters: hits, securityEvents: events };
}

const TASKS: Record<string, (deadline: number) => Promise<TaskResult>> = {
  housekeeping: () => housekeeping(),
  "lead-retention": leadRetention,
  "analytics-retention": analyticsRetention,
};

async function cron(ctx: Ctx) {
  authorise(ctx);
  const which = ctx.params.task ?? "retention";
  const names = which === "retention" ? Object.keys(TASKS) : Object.hasOwn(TASKS, which) ? [which] : null;
  if (names === null) throw new HttpError(404, "Not Found");
  const started = Date.now(), deadline = started + BUDGET_MS;
  const results: Record<string, unknown> = {};
  let failed = false;
  for (const name of names) {
    try {
      results[name] = await TASKS[name](deadline);
    } catch (e) {
      failed = true;
      results[name] = { error: (e as { code?: string }).code ?? (e as Error).name };
      console.error(`[cron] ${name} failed:`, (e as Error).message);
    }
  }
  const body = { ok: !failed, ranAt: new Date(started), tookMs: Date.now() - started, results };
  console.info(`[cron] ${which}: ${JSON.stringify(results)}`);
  return new Res(failed ? 500 : 200, body);
}

export function register(r: Router) {
  r.get("/actuator/health", health);
  for (const p of ["/internal/cron", "/internal/cron/:task"]) { r.get(p, cron); r.post(p, cron); }
}

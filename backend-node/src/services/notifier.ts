import { config } from "../config/env";
import type { Db } from "../database/pool";
import type { Ctx } from "../http/context";
import { instant } from "../utils/text";
import { notify } from "./audit";

/**
 * LeadNotifier. The dashboard notification is written now, inside the caller's transaction (so it exists only if the
 * enquiry does); the log line and the optional webhook (ENQUIRY_WEBHOOK_URL, https only) run after the response is ready.
 * The webhook payload carries the reference, kind, project and domain only: no personal data.
 * kind: CUSTOMIZE (project request form), CUSTOM (Unlock Projects wizard), PROJECT (one project), CATALOGUE (unlock form).
 */
export async function newInterest(database: Db, ctx: Ctx, reference: string, kind: string, project: string, domain: string | null) {
  const title = kind === "CUSTOMIZE" ? `New project request ${reference}` : kind === "CUSTOM" ? `New Unlock Projects enquiry ${reference}`
    : kind === "PROJECT" ? `New project enquiry ${reference}` : `New lead ${reference}`;
  await notify(database, kind === "CUSTOMIZE" ? "REQUEST" : "LEAD", title, project + (!domain || domain.trim() === "" ? "" : ` · ${domain}`),
    kind === "CUSTOMIZE" ? `/admin/requests?ref=${reference}` : `/admin/leads?ref=${reference}`);
  ctx.after.push(async () => {
    console.info(`[lead] New ${kind.toLowerCase()} enquiry ${reference} — ${project} [${domain}]`);
    const webhook = config().notify.webhookUrl;
    if (webhook === "" || !webhook.startsWith("https://")) return;
    const payload = {
      event: "lead.interest", reference, kind, project, domain, createdAt: instant(new Date()),
      text: `New ${kind === "CUSTOM" ? "custom project request" : "project enquiry"} ${reference}: ${project} — ${config().frontendUrl}/admin/leads`,
    };
    try {
      const r = await fetch(webhook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) });
      if (r.status >= 300) console.warn(`[lead] Enquiry webhook returned ${r.status} for ${reference}`);
    } catch (e) {
      console.warn(`[lead] Enquiry webhook failed for ${reference}: ${(e as Error).message}`);
    }
  });
}

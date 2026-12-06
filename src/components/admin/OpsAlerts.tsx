import Link from "next/link";
import { AlertTriangle, ArrowRight, OctagonAlert } from "lucide-react";

/** One operational alert from the API (OpsHealthService): backups, disk space, traffic spikes, refused sign-ins. */
export type OpsAlert = { level: "critical" | "warning" | "info"; code: string; title: string; message: string; link?: string };

/** Alerts, most severe first. Each links to the page where it can be dealt with. Renders nothing when there are none. */
export function OpsAlerts({ alerts }: { alerts?: OpsAlert[] }) {
  if (!alerts?.length) return null;
  return (
    <ul className="mt-6 space-y-2" aria-label="System alerts" data-testid="ops-alerts">
      {alerts.map((a) => {
        const critical = a.level === "critical";
        const Icon = critical ? OctagonAlert : AlertTriangle;
        const body = (
          <>
            <Icon size={18} aria-hidden className={`mt-0.5 shrink-0 ${critical ? "text-red-700" : "text-amber-700"}`} />
            <span className="min-w-0 flex-1">
              <strong className="block">{a.title}</strong>
              <span className="block text-muted">{a.message}</span>
            </span>
            {a.link && <ArrowRight size={16} aria-hidden className="mt-1 shrink-0 opacity-60" />}
          </>
        );
        const cls = `flex items-start gap-3 rounded-2xl border p-4 text-sm ${critical ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`;
        return (
          <li key={a.code} data-code={a.code}>
            {a.link ? <Link href={a.link} className={`${cls} transition hover:shadow-sm`}>{body}</Link> : <div className={cls}>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}

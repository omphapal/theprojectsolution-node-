"use client";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { fmt } from "@/components/admin/charts";
import { Empty, Problem, unwrap, when } from "@/components/admin/ui";

type Row = {
  id: number; visitor: string; startedAt: string; lastSeenAt: string; landingPage: string; exitPage: string; source: string; referrer?: string | null;
  device: string; browser: string; os: string; country?: string | null; pageViews: number; engagedSeconds: number; returning: boolean; conversions: number;
};
type Page = { from: string; to: string; total: number; page: number; pageSize: number; items: Row[] };
type Timeline = Omit<Row, "landingPage" | "exitPage" | "conversions"> & {
  visitorSessions: number; firstSeenAt: string; utmSource?: string; utmMedium?: string; utmCampaign?: string;
  steps: { at: string; kind: "page" | "event"; path: string; name?: string; label?: string; conversion: boolean; seconds?: number }[];
};

const IST = (d: Date) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);
const today = () => IST(new Date());
const daysAgo = (n: number) => IST(new Date(Date.now() - n * 86400000));
const dur = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`);
const PRESETS = [
  { label: "Today", from: () => today(), to: () => today() },
  { label: "Yesterday", from: () => daysAgo(1), to: () => daysAgo(1) },
  { label: "7 days", from: () => daysAgo(6), to: () => today() },
  { label: "30 days", from: () => daysAgo(29), to: () => today() },
];

/**
 * Past visits (consented analytics only), filterable by date, device, source, country, new/returning and conversions.
 * Visitors appear as a short pseudonymous code; clicking a row shows that visit step by step.
 */
export function SessionExplorer() {
  const [f, setF] = useState({ from: daysAgo(6), to: today(), device: "", source: "", country: "", visitor: "", converted: false, page: 1 });
  const [open, setOpen] = useState<number | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, page: 1, ...patch }));
  const qs = new URLSearchParams(Object.entries({ ...f, converted: f.converted ? "true" : "" }).filter(([, v]) => v !== "" && v !== undefined).map(([k, v]) => [k, String(v)])).toString();
  const q = useQuery({ queryKey: ["admin", "sessions", qs], queryFn: () => unwrap(api.get<Page>(`${E.adminSessions}?${qs}`)), placeholderData: keepPreviousData });
  const d = q.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  const sel = "rounded-xl border border-line bg-white px-3 py-2 text-sm";

  return (
    <section className="mt-12" aria-labelledby="visit-history">
      <h2 id="visit-history" className="font-display text-2xl font-semibold tracking-tight">Visit history</h2>
      <p className="mt-1 text-sm text-muted">Every visit from people who accepted analytics. Visitors are shown as a short code, never by name or address. India dates.</p>
      <div className="mt-4 flex flex-wrap items-end gap-2" role="group" aria-label="Filters">
        {PRESETS.map((p) => {
          const active = f.from === p.from() && f.to === p.to();
          return <button key={p.label} type="button" aria-pressed={active} onClick={() => set({ from: p.from(), to: p.to() })} className={`rounded-full px-3 py-1.5 text-sm ${active ? "bg-ink text-white" : "bg-white"}`}>{p.label}</button>;
        })}
        <label className="text-xs text-muted">From<input type="date" className={`${sel} ml-1`} value={f.from} max={f.to} onChange={(e) => e.target.value && set({ from: e.target.value })} /></label>
        <label className="text-xs text-muted">To<input type="date" className={`${sel} ml-1`} value={f.to} min={f.from} max={today()} onChange={(e) => e.target.value && set({ to: e.target.value })} /></label>
        <select aria-label="Device" className={sel} value={f.device} onChange={(e) => set({ device: e.target.value })}><option value="">All devices</option>{["desktop", "mobile", "tablet", "unknown"].map((x) => <option key={x}>{x}</option>)}</select>
        <select aria-label="Source" className={sel} value={f.source} onChange={(e) => set({ source: e.target.value })}><option value="">All sources</option>{["direct", "search", "social", "referral", "campaign", "email", "internal"].map((x) => <option key={x}>{x}</option>)}</select>
        <select aria-label="New or returning" className={sel} value={f.visitor} onChange={(e) => set({ visitor: e.target.value })}><option value="">New and returning</option><option value="new">New</option><option value="returning">Returning</option></select>
        <input aria-label="Country code" placeholder="Country (IN)" maxLength={2} className={`${sel} w-28 uppercase`} value={f.country} onChange={(e) => { const v = e.target.value.replace(/[^a-z]/gi, ""); if (v.length === 0 || v.length === 2) set({ country: v }); else setF((x) => ({ ...x, country: v })); }} />
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={f.converted} onChange={(e) => set({ converted: e.target.checked })} /> Converted only</label>
      </div>
      {q.isError && <Problem error={q.error} what="load visit history" />}
      {q.isLoading && <div className="skeleton mt-4 h-40 rounded-2xl" aria-busy="true" />}
      {d && (d.items.length === 0 ? <div className="mt-4"><Empty title="No visits match">Try a longer date range or fewer filters.</Empty></div> : (
        <>
          <p className="mt-4 text-sm text-muted" aria-live="polite">{fmt(d.total)} visit{d.total === 1 ? "" : "s"} · {d.from} to {d.to}</p>
          <div className="mt-2 overflow-x-auto rounded-2xl border border-line bg-card">
            <table className="rtable w-full text-left text-sm">
              <thead><tr className="border-b border-line text-muted">{["Started", "Visitor", "Landed on", "Pages", "Time", "Source", "Device", "Country", "Converted"].map((c) => <th key={c} className="px-4 py-2.5 font-medium">{c}</th>)}</tr></thead>
              <tbody>{d.items.map((s) => (
                <tr key={s.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-paper" onClick={() => setOpen(s.id)}>
                  <td data-label="Started" className="px-4 py-2.5"><button type="button" className="text-left underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); setOpen(s.id); }}>{when(s.startedAt)}</button></td>
                  <td data-label="Visitor" className="px-4 py-2.5 font-mono text-xs">{s.visitor}{s.returning ? " · returning" : ""}</td>
                  <td data-label="Landed on" className="max-w-56 truncate px-4 py-2.5">{s.landingPage}</td>
                  <td data-label="Pages" className="px-4 py-2.5 tabular-nums">{s.pageViews}</td>
                  <td data-label="Time" className="px-4 py-2.5 tabular-nums">{dur(s.engagedSeconds)}</td>
                  <td data-label="Source" className="px-4 py-2.5 capitalize">{s.source}{s.referrer ? ` · ${s.referrer}` : ""}</td>
                  <td data-label="Device" className="px-4 py-2.5 capitalize">{s.device} · {s.browser} · {s.os}</td>
                  <td data-label="Country" className="px-4 py-2.5">{s.country || "—"}</td>
                  <td data-label="Converted" className="px-4 py-2.5">{s.conversions > 0 ? `Yes (${s.conversions})` : "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav className="mt-3 flex items-center gap-2 text-sm" aria-label="Visit history pages">
              <button type="button" className="btn btn-ghost !min-h-9" disabled={f.page <= 1} onClick={() => setF((x) => ({ ...x, page: x.page - 1 }))}><ChevronLeft size={15} aria-hidden /> Previous</button>
              <span>Page {f.page} of {pages}</span>
              <button type="button" className="btn btn-ghost !min-h-9" disabled={f.page >= pages} onClick={() => setF((x) => ({ ...x, page: x.page + 1 }))}>Next <ChevronRight size={15} aria-hidden /></button>
            </nav>
          )}
        </>
      ))}
      {open !== null && <VisitTimeline id={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function VisitTimeline({ id, onClose }: { id: number; onClose: () => void }) {
  const q = useQuery({ queryKey: ["admin", "session", id], queryFn: () => unwrap(api.get<Timeline>(E.adminSession(id))) });
  const t = q.data;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="visit-title" className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="h-full w-full max-w-lg overflow-y-auto bg-paper p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h3 id="visit-title" className="font-display text-xl font-semibold">Visit {t ? <span className="font-mono text-base">{t.visitor}</span> : ""}</h3>
          <button type="button" autoFocus className="btn btn-ghost !min-h-9" onClick={onClose} aria-label="Close"><X size={16} aria-hidden /></button>
        </div>
        {q.isError && <Problem error={q.error} what="load this visit" />}
        {q.isLoading && <div className="skeleton mt-4 h-40 rounded-2xl" aria-busy="true" />}
        {t && (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted">Started</dt><dd>{when(t.startedAt)}</dd>
              <dt className="text-muted">Engaged time</dt><dd>{dur(t.engagedSeconds)} · {t.pageViews} page{t.pageViews === 1 ? "" : "s"}</dd>
              <dt className="text-muted">Came from</dt><dd className="capitalize">{t.source}{t.referrer ? ` · ${t.referrer}` : ""}{t.utmCampaign ? ` · campaign ${t.utmCampaign}` : ""}</dd>
              <dt className="text-muted">Device</dt><dd className="capitalize">{t.device} · {t.browser} · {t.os}</dd>
              <dt className="text-muted">Country</dt><dd>{t.country || "Unknown"}</dd>
              <dt className="text-muted">This visitor</dt><dd>{t.visitorSessions} visit{t.visitorSessions === 1 ? "" : "s"} since {when(t.firstSeenAt)}</dd>
            </dl>
            <ol className="mt-6 space-y-2 border-l border-line pl-4 text-sm">
              {t.steps.map((s, i) => (
                <li key={i} className="relative">
                  <span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ${s.conversion ? "bg-emerald-600" : s.kind === "page" ? "bg-ink" : "bg-line"}`} aria-hidden />
                  <span className="text-xs text-muted">{new Date(s.at).toLocaleTimeString("en-IN", { timeStyle: "medium" })}</span>{" "}
                  {s.kind === "page"
                    ? <><strong>{s.path}</strong>{s.seconds ? <span className="text-muted"> · {dur(s.seconds)}</span> : null}</>
                    : <span className={s.conversion ? "font-medium text-emerald-800" : ""}>{s.name?.replace(/_/g, " ")}{s.label ? `: ${s.label}` : ""}{s.conversion ? " (conversion)" : ""}</span>}
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </div>
  );
}

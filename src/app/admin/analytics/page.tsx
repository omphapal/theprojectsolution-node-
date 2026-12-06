"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { TRACKS } from "@/lib/catalogue";
import { BarList, StatTile, TrendChart, fmt, fmtDuration, type BarRow } from "@/components/admin/charts";

type Count = { label: string; count: number; sessions?: number; source?: string };
type Summary = {
  range: { days: number; from: string; to: string; timezoneOffset: string };
  totals: { visitors: number; newVisitors: number; returningVisitors: number; sessions: number; pageViews: number; avgSessionSeconds: number; pagesPerSession: number; bounceRate: number; conversions: number; conversionRate: number };
  periods: { today: number; last7Days: number; last30Days: number };
  series: { bucket: string; visitors: number; sessions: number; pageViews: number }[];
  topPages: { path: string; views: number; visitors: number; avgSeconds: number }[];
  topProjects: { path: string; views: number; visitors: number }[];
  landingPages: Count[]; sources: Count[]; referrers: Count[]; campaigns: Count[];
  devices: Count[]; browsers: Count[]; operatingSystems: Count[]; countries: Count[];
  conversions: Count[]; interactions: Count[];
  categories?: { label: string; count: number }[]; funnel?: Record<string, number>;
};

const RANGES = [1, 7, 30, 90, 365] as const;
const METRICS = [["visitors", "Visitors"], ["sessions", "Sessions"], ["pageViews", "Page views"]] as const;
const SOURCE: Record<string, string> = { direct: "Direct / bookmarks", search: "Search engines", social: "Social media", referral: "Other websites", campaign: "Campaigns (UTM)", email: "Email", internal: "Internal" };
const EVENT: Record<string, string> = {
  whatsapp_click: "WhatsApp chats started", call_click: "Phone calls", email_click: "Emails", enquiry_submit: "Enquiry forms sent",
  custom_request_submit: "Custom project requests", finder_complete: "Customize wizard: recommendations shown", project_save: "Projects saved",
  project_compare: "Added to compare", search: "Site searches", outbound_click: "Outbound links",
  request_form_open: "Request form opened", request_form_start: "Request form started", category_view: "Category pages opened",
};
const DEVICE: Record<string, string> = { desktop: "Desktop", mobile: "Mobile", tablet: "Tablet", unknown: "Unknown" };
const regionName = (code: string) => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code; } catch { return code; } };
/** Readable label from a project path (the admin bundle carries no catalogue data). */
const projectLabel = (path: string) => { const s = path.replace("/projects/", "").replace(/-/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };

const rows = (list: Count[] | undefined, name: (s: string) => string = (s) => s): BarRow[] => (list ?? []).map((r) => ({ label: name(r.label), value: r.count }));

export default function AnalyticsPage() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [metric, setMetric] = useState<(typeof METRICS)[number][0]>("visitors");
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["admin", "analytics", days],
    queryFn: async () => { const r = await api.get<Summary>(E.adminAnalytics + qs({ days })); if (!r.ok) throw Object.assign(new Error(r.error), { status: r.status }); return r.data; },
  });
  const t = data?.totals;
  const share = (n: number) => (t && t.sessions ? `${Math.round((n / t.sessions) * 100)}% of sessions` : undefined);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Analytics</h1>
          <p className="mt-1 text-sm text-muted">Consent-based, first-party visitor data · bots excluded · days counted in Indian Standard Time</p>
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Date range" className="flex rounded-xl border border-line bg-card p-1">
            {RANGES.map((d) => (
              <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
                className={`min-h-9 rounded-lg px-3 text-sm font-medium transition-colors ${days === d ? "bg-ink text-white" : "text-ink-2 hover:bg-paper"}`}>
                {d === 1 ? "Today" : d === 365 ? "12 months" : `${d} days`}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => refetch()} className="btn btn-ghost btn-sm" disabled={isFetching}>{isFetching ? "Refreshing…" : "Refresh"}</button>
        </div>
      </div>

      {isLoading && <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div>}
      {error && (
        <div role="alert" className="mt-6 rounded-2xl border border-line bg-card p-6">
          <p className="font-semibold">Analytics could not be loaded.</p>
          <p className="mt-1 text-sm text-muted">{(error as { status?: number }).status === 404 ? <>This API version does not expose <code className="font-mono">{E.adminAnalytics}</code>. Deploy the backend with migration V2.</> : (error as Error).message}</p>
          <button type="button" className="btn btn-ghost btn-sm mt-4" onClick={() => refetch()}>Try again</button>
        </div>
      )}

      {data && t && (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label="Unique visitors" value={fmt(t.visitors)} hint={`${fmt(t.newVisitors)} new · ${fmt(t.returningVisitors)} returning`} />
            <StatTile label="Sessions" value={fmt(t.sessions)} hint={`${fmt(t.pageViews)} page views · ${t.pagesPerSession} per session`} />
            <StatTile label="Average session" value={fmtDuration(t.avgSessionSeconds)} hint={`${t.bounceRate}% single-page sessions`} />
            <StatTile label="Conversions" value={fmt(t.conversions)} hint={`${t.conversionRate}% of sessions converted`} />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <StatTile label="Visitors today" value={fmt(data.periods.today)} />
            <StatTile label="Last 7 days" value={fmt(data.periods.last7Days)} />
            <StatTile label="Last 30 days" value={fmt(data.periods.last30Days)} />
          </div>

          <section className="mt-3 rounded-2xl border border-line bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold">{METRICS.find((m) => m[0] === metric)![1]} per {days > 120 ? "month" : "day"}</h2>
              <div role="group" aria-label="Metric" className="flex rounded-lg bg-paper p-0.5 text-sm">
                {METRICS.map(([k, l]) => <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)} className={`min-h-8 rounded-md px-2.5 ${metric === k ? "bg-card font-medium text-ink shadow-sm" : "text-muted hover:text-ink"}`}>{l}</button>)}
              </div>
            </div>
            <div className="mt-4">
              {t.sessions === 0
                ? <p className="py-16 text-center text-sm text-muted">No consented visits recorded in this period yet. Data appears once visitors accept analytics cookies.</p>
                : <TrendChart points={data.series.map((s) => ({ bucket: s.bucket, value: s[metric] }))} label={METRICS.find((m) => m[0] === metric)![1]} monthly={days > 120} />}
            </div>
          </section>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Funnel f={data.funnel} />
            <BarList title="Most opened project categories" rows={(data.categories ?? []).map((c) => ({ label: TRACKS[c.label]?.label ?? c.label, value: Number(c.count) }))} empty="No category pages opened in this period." />
            <BarList title="Most visited pages" rows={data.topPages.map((p) => ({ label: p.path, value: p.views, note: p.avgSeconds ? `${fmtDuration(p.avgSeconds)} avg` : undefined }))} max={10} />
            <BarList title="Most viewed projects" rows={data.topProjects.map((p) => ({ label: projectLabel(p.path), value: p.views }))} />
            <BarList title="Traffic sources" rows={rows(data.sources, (s) => SOURCE[s] ?? s)} />
            <BarList title="Referring websites" rows={rows(data.referrers)} empty="No referring websites in this period." />
            <BarList title="Conversions" rows={(data.conversions ?? []).map((c) => ({ label: EVENT[c.label] ?? c.label, value: c.count, note: share(c.sessions ?? 0) }))} empty="No WhatsApp chats, calls or form submissions recorded yet." />
            <BarList title="Engagement actions" rows={rows(data.interactions, (s) => EVENT[s] ?? s)} empty="No Finder, save, compare or search actions yet." />
            <BarList title="Devices" rows={rows(data.devices, (s) => DEVICE[s] ?? s)} />
            <BarList title="Browsers" rows={rows(data.browsers)} />
            <BarList title="Operating systems" rows={rows(data.operatingSystems)} />
            <BarList title="Countries" rows={rows(data.countries, regionName)} empty="Country is only available when the site runs behind a CDN that sends a country header (e.g. Cloudflare)." />
            <BarList title="Landing pages" rows={rows(data.landingPages)} />
            <BarList title="Campaigns (UTM)" rows={(data.campaigns ?? []).map((c) => ({ label: c.label, value: c.count, note: c.source ?? undefined }))} empty="Add ?utm_source=…&utm_campaign=… to links you share to see campaigns here." />
          </div>
          <p className="mt-6 text-xs text-muted">Only visitors who accept analytics cookies are counted, so totals understate real traffic. <Link href="/admin/visitors" className="underline">Live visitors →</Link></p>
        </>
      )}
    </section>
  );
}

/** Request form funnel: sessions that opened the form, started filling it and sent it. */
function Funnel({ f }: { f?: Record<string, number> }) {
  const steps = [["request_form_open", "Opened the request form"], ["request_form_start", "Started filling it in"], ["custom_request_submit", "Sent the request"]] as const;
  const top = Number(f?.request_form_open ?? 0);
  return (
    <div className="rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-base font-semibold">Project request form</h2>
      {!f || top === 0 ? <p className="mt-3 text-sm text-muted">Nobody opened the request form in this period (or they did not allow analytics).</p> : (
        <ol className="mt-4 space-y-3">
          {steps.map(([k, label]) => {
            const n = Number(f[k] ?? 0); const pct = top ? Math.round((n / top) * 100) : 0;
            return <li key={k}><div className="flex justify-between text-sm"><span>{label}</span><span className="tabular-nums">{fmt(n)} · {pct}%</span></div><div className="mt-1 h-2.5 rounded-full bg-paper"><div className="h-2.5 rounded-full bg-[#7d3fb0]" style={{ width: `${pct}%` }} /></div></li>;
          })}
        </ol>
      )}
      {top > 0 && <p className="mt-3 text-xs text-muted">Completion rate: {Math.round((Number(f?.custom_request_submit ?? 0) / top) * 100)}% of visitors who opened the form sent it.</p>}
    </div>
  );
}

"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";

type Summary = {
  visitsByDay?: { date: string; count: number }[];
  topPages?: { path: string; count: number }[];
  topProjects?: { title: string; count: number }[];
  sources?: { source: string; count: number }[];
  devices?: { device: string; count: number }[];
  browsers?: { browser: string; count: number }[];
  searches?: { term: string; count: number }[];
  conversions?: { event: string; count: number }[];
};

function Bars({ title, rows }: { title: string; rows?: { label: string; count: number }[] }) {
  if (!rows?.length) return null;
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <section className="rounded-2xl bg-white p-5">
      <h2 className="text-lg">{title}</h2>
      <ul className="mt-4 space-y-2.5">{rows.slice(0, 8).map((r) => (
        <li key={r.label} className="text-sm"><div className="flex justify-between gap-4"><span className="truncate">{r.label}</span><span className="font-mono">{r.count}</span></div><div className="mt-1 h-1.5 rounded bg-ink/8" style={{ background: "rgba(20,22,26,.08)" }}><div className="h-full rounded bg-cobalt" style={{ width: `${(r.count / max) * 100}%` }} /></div></li>
      ))}</ul>
    </section>
  );
}

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const { data, error, isLoading } = useQuery({ queryKey: ["admin", "analytics", days], queryFn: async () => { const r = await api.get<Summary>(E.adminAnalytics + qs({ days })); if (!r.ok) throw Object.assign(new Error(r.error), { status: r.status }); return r.data; } });
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4"><h1 className="text-3xl">Analytics</h1>
        <label className="text-sm">Range <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="field !min-h-10 ml-2 w-auto">{[7, 30, 90].map((d) => <option key={d} value={d}>Last {d} days</option>)}</select></label></div>
      {isLoading && <p className="mt-6 text-slate-soft">Loading…</p>}
      {error && <p role="alert" className="mt-6 rounded-xl bg-white p-6">{(error as { status?: number }).status === 404 ? <>The backend does not expose <code className="font-mono">{E.adminAnalytics}</code> yet (see docs/API_REQUIREMENTS.md).</> : `Could not load analytics: ${(error as Error).message}`}</p>}
      {data && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {data.visitsByDay && data.visitsByDay.length > 0 && (
            <section className="rounded-2xl bg-white p-5 lg:col-span-2"><h2 className="text-lg">Visits per day</h2>
              <div className="mt-4 flex h-40 items-end gap-1" role="img" aria-label="Bar chart of visits per day">{data.visitsByDay.map((d) => { const max = Math.max(...data.visitsByDay!.map((x) => x.count), 1); return <div key={d.date} title={`${d.date}: ${d.count}`} className="flex-1 rounded-t bg-cobalt" style={{ height: `${Math.max(2, (d.count / max) * 100)}%` }} />; })}</div></section>
          )}
          <Bars title="Top pages" rows={data.topPages?.map((x) => ({ label: x.path, count: x.count }))} />
          <Bars title="Most viewed projects" rows={data.topProjects?.map((x) => ({ label: x.title, count: x.count }))} />
          <Bars title="Traffic sources" rows={data.sources?.map((x) => ({ label: x.source, count: x.count }))} />
          <Bars title="Devices" rows={data.devices?.map((x) => ({ label: x.device, count: x.count }))} />
          <Bars title="Browsers" rows={data.browsers?.map((x) => ({ label: x.browser, count: x.count }))} />
          <Bars title="Search terms" rows={data.searches?.map((x) => ({ label: x.term, count: x.count }))} />
          <Bars title="Conversions" rows={data.conversions?.map((x) => ({ label: x.event, count: x.count }))} />
        </div>
      )}
    </section>
  );
}

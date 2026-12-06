"use client";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { fmt } from "@/components/admin/charts";
import { SessionExplorer } from "@/components/admin/SessionExplorer";

type Live = {
  activeSessions: number;
  windowMinutes: number;
  sessions: { currentPage: string; landingPage: string; device: string; browser: string; country: string; source: string; pageViews: number; startedAt: string; lastSeenAt: string }[];
};

const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.floor(s / 60)}m ago`;
};

/** Anonymous sessions active in the last five minutes; refreshes every 15 seconds while the tab is visible. */
export default function Visitors() {
  const { data, error, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ["admin", "live"],
    queryFn: async () => { const r = await api.get<Live>(E.adminLive, { timeoutMs: 8000 }); if (!r.ok) throw Object.assign(new Error(r.error), { status: r.status }); return r.data; },
    refetchInterval: 15000,
    refetchIntervalInBackground: false,
  });
  return (
    <section>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Live visitors</h1>
      <p className="mt-1 text-sm text-muted">Anonymous sessions active in the last {data?.windowMinutes ?? 5} minutes · refreshes every 15 seconds{dataUpdatedAt ? ` · updated ${new Date(dataUpdatedAt).toLocaleTimeString("en-IN")}` : ""}</p>
      {isLoading && <div className="skeleton mt-6 h-40 rounded-2xl" aria-busy="true" />}
      {error && <p role="alert" className="mt-6 rounded-2xl border border-line bg-card p-6">Could not load live visitors: {(error as Error).message}</p>}
      {data && (
        <>
          <p className="mt-6 font-display text-6xl font-semibold tracking-tight tabular-nums">{fmt(data.activeSessions)}<span className="ml-3 align-middle font-sans text-base font-normal text-muted">active {data.activeSessions === 1 ? "session" : "sessions"}</span></p>
          {data.sessions.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-line bg-card p-6 text-sm text-muted">Nobody who accepted analytics is on the site right now.</p>
          ) : (
            <div className="mt-6 overflow-x-auto rounded-2xl border border-line bg-card">
              <table className="rtable w-full text-left text-sm">
                <thead><tr className="border-b border-line text-muted">{["Current page", "Landed on", "Pages", "Source", "Device", "Country", "Last active"].map((c) => <th key={c} className="px-4 py-2.5 font-medium">{c}</th>)}</tr></thead>
                <tbody>{data.sessions.map((s, i) => (
                  <tr key={i} className="border-b border-line last:border-0">
                    <td data-label="Current page" className="px-4 py-2.5 font-medium">{s.currentPage}</td>
                    <td data-label="Landed on" className="px-4 py-2.5 text-ink-2">{s.landingPage}</td>
                    <td data-label="Pages" className="px-4 py-2.5 tabular-nums">{s.pageViews}</td>
                    <td data-label="Source" className="px-4 py-2.5 capitalize">{s.source}</td>
                    <td data-label="Device" className="px-4 py-2.5 capitalize">{s.device} · {s.browser}</td>
                    <td data-label="Country" className="px-4 py-2.5">{s.country || "—"}</td>
                    <td data-label="Last active" className="px-4 py-2.5 text-muted">{ago(s.lastSeenAt)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}
      <SessionExplorer />
    </section>
  );
}

"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { cell } from "@/components/admin/DataTable";

type Live = { activeSessions?: number; sessions?: Record<string, unknown>[] };

/** Polls the live endpoint; upgrades to Server-Sent Events only if the backend exposes the stream. */
export default function Visitors() {
  const [data, setData] = useState<Live | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [live, setLive] = useState<"sse" | "poll">("poll");

  useEffect(() => {
    let stop = false;
    const load = async () => {
      const r = await api.get<Live | Record<string, unknown>[]>(E.adminLive, { timeoutMs: 8000 });
      if (stop) return;
      if (!r.ok) return setState(r.status === 404 ? "missing" : "error");
      const d = Array.isArray(r.data) ? { sessions: r.data, activeSessions: r.data.length } : r.data;
      setData(d); setState("ok");
    };
    load();
    let es: EventSource | null = null;
    try {
      es = new EventSource(`/backend${E.adminLiveStream}`, { withCredentials: true });
      es.onopen = () => setLive("sse");
      es.onmessage = () => load();
      es.onerror = () => { es?.close(); setLive("poll"); };
    } catch {}
    const t = setInterval(() => es?.readyState !== 1 && load(), 15000);
    return () => { stop = true; clearInterval(t); es?.close(); };
  }, []);

  const cols = data?.sessions?.[0] ? Object.keys(data.sessions[0]).filter((k) => typeof data.sessions![0][k] !== "object" && !/ip|fingerprint/i.test(k)).slice(0, 7) : [];
  return (
    <section>
      <h1 className="text-3xl">Live visitors</h1>
      <p className="mt-1 text-sm text-slate-soft">Anonymous sessions only · updates via {live === "sse" ? "live stream" : "15-second refresh"}</p>
      {state === "loading" && <p className="mt-6 text-slate-soft">Loading…</p>}
      {state === "missing" && <p className="mt-6 rounded-xl bg-white p-6">The backend does not expose <code className="font-mono">{E.adminLive}</code> yet (see docs/API_REQUIREMENTS.md).</p>}
      {state === "error" && <p role="alert" className="mt-6 rounded-xl bg-white p-6 text-red-800">Could not load live visitors.</p>}
      {state === "ok" && data && (<>
        <p className="mt-6 text-5xl font-semibold tracking-tight">{data.activeSessions ?? data.sessions?.length ?? 0}<span className="ml-3 text-base font-normal text-slate-soft">active sessions</span></p>
        {data.sessions && data.sessions.length > 0 && (
          <div className="mt-6 overflow-x-auto rounded-2xl bg-white p-4"><table className="rtable w-full text-left text-sm"><thead><tr className="border-b hairline">{cols.map((c) => <th key={c} className="px-3 py-2 font-medium capitalize text-slate-soft">{c.replace(/([A-Z])/g, " $1")}</th>)}</tr></thead>
            <tbody>{data.sessions.map((s, i) => <tr key={i} className="border-b hairline last:border-0">{cols.map((c) => <td key={c} data-label={c} className="px-3 py-2.5">{cell(s[c])}</td>)}</tr>)}</tbody></table></div>
        )}
      </>)}
    </section>
  );
}

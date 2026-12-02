"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";

type Overview = { totals?: Record<string, number>; recentSubmissions?: Record<string, unknown>[] } & Record<string, unknown>;
const pretty = (k: string) => k.replace(/([A-Z])/g, " $1").replace(/_/g, " ");

export default function AdminOverview() {
  const { data, error, isLoading } = useQuery({ queryKey: ["admin", "overview"], queryFn: async () => { const r = await api.get<Overview>(E.adminOverview); if (!r.ok) throw Object.assign(new Error(r.error), { status: r.status }); return r.data; } });
  const totals = data?.totals ?? Object.fromEntries(Object.entries(data ?? {}).filter(([, v]) => typeof v === "number")) as Record<string, number>;
  return (
    <section>
      <h1 className="text-3xl">Overview</h1>
      {isLoading && <p className="mt-6 text-slate-soft">Loading…</p>}
      {error && <p role="alert" className="mt-6 rounded-xl bg-white p-6">{(error as { status?: number }).status === 404 ? <>The backend does not expose <code className="font-mono">{E.adminOverview}</code> yet (see docs/API_REQUIREMENTS.md).</> : `Could not load overview: ${(error as Error).message}`}</p>}
      {data && (
        <dl className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Object.entries(totals).map(([k, v]) => <div key={k} className="rounded-2xl bg-white p-5"><dd className="text-4xl font-semibold tracking-tight">{v.toLocaleString("en-IN")}</dd><dt className="mt-1 text-sm capitalize text-slate-soft">{pretty(k)}</dt></div>)}
        </dl>
      )}
      <div className="mt-8 flex flex-wrap gap-3 text-sm"><Link className="btn btn-dark !min-h-10" href="/admin/custom-requests">Custom requests</Link><Link className="btn btn-ghost !min-h-10" href="/admin/enquiries">Enquiries</Link><Link className="btn btn-ghost !min-h-10" href="/admin/projects">Projects</Link></div>
    </section>
  );
}

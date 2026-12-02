"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api/client";
import { normalizePage } from "@/lib/api/services";
import type { AdminModule } from "./modules";

type Row = Record<string, unknown>;

export function cell(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "object") return Array.isArray(v) ? v.map((x) => (typeof x === "object" ? "" : String(x))).filter(Boolean).join(", ") || "—" : "—";
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}T/.test(s) ? new Date(s).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : s.length > 90 ? s.slice(0, 90) + "…" : s;
}

const SKIP = /password|secret|token|hash|otp/i; // never render sensitive-looking columns

/** Generic admin list: server-side search/pagination via Spring Boot, columns inferred from the real response. */
export default function DataTable({ mod }: { mod: AdminModule }) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const qc = useQueryClient();
  const key = ["admin", mod.slug, page, term];

  const { data, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const r = await api.get<unknown>(mod.endpoint + qs({ page, pageSize: 20, q: term }), { timeoutMs: 15000 });
      if (!r.ok) throw Object.assign(new Error(r.error), { status: r.status });
      return normalizePage<Row>(r.data, page, 20);
    },
  });

  const act = useMutation({
    mutationFn: async ({ id, kind, value }: { id: string; kind: "status" | "publish"; value: string }) => {
      const r = await api.patch(`${mod.endpoint}/${id}/${kind}`, kind === "status" ? { status: value } : { published: value === "true" });
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", mod.slug] }),
  });

  const cols = data?.items[0] ? Object.keys(data.items[0]).filter((k) => !SKIP.test(k) && typeof data.items[0][k] !== "object").slice(0, 7) : [];
  const status = (e: unknown) => (e as { status?: number } | null)?.status;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl">{mod.label}</h1>{mod.note && <p className="mt-1 max-w-2xl text-sm text-slate-soft">{mod.note}</p>}</div>
        <form onSubmit={(e) => { e.preventDefault(); setPage(1); setTerm(q); }} role="search" className="flex gap-2"><input value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Search ${mod.label}`} placeholder="Search…" className="field !min-h-10 w-56" /><button className="btn btn-dark !min-h-10">Search</button></form>
      </div>

      <div className="mt-6 rounded-2xl border hairline bg-white p-2 md:p-4">
        {isLoading && <p className="p-6 text-slate-soft">Loading…</p>}
        {error && (status(error) === 404
          ? <p className="p-6">The backend does not expose <code className="font-mono">{mod.endpoint}</code> yet. See docs/API_REQUIREMENTS.md.</p>
          : status(error) === 401 || status(error) === 403
            ? <p className="p-6">Your role does not have access to this module.</p>
            : <p role="alert" className="p-6 text-red-800">Could not load data: {(error as Error).message}</p>)}
        {data && data.items.length === 0 && <p className="p-6 text-slate-soft">No records.</p>}
        {data && data.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="rtable w-full text-left text-sm">
              <thead><tr className="border-b hairline">{cols.map((c) => <th key={c} className="px-3 py-2 font-medium capitalize text-slate-soft">{c.replace(/([A-Z])/g, " $1")}</th>)}{(mod.statuses || mod.publishable) && <th className="px-3 py-2 font-medium text-slate-soft">Action</th>}</tr></thead>
              <tbody>
                {data.items.map((row, i) => {
                  const id = String(row.id ?? i);
                  return (
                    <tr key={id} className="border-b hairline last:border-0 hover:bg-paper/60">
                      {cols.map((c) => <td key={c} data-label={c} className="px-3 py-2.5 align-top">{cell(row[c])}</td>)}
                      {(mod.statuses || mod.publishable) && (
                        <td data-label="action" className="px-3 py-2.5">
                          {mod.statuses && <select aria-label="Change status" value={String(row.status ?? "")} onChange={(e) => act.mutate({ id, kind: "status", value: e.target.value })} className="field !min-h-9 !py-1 text-sm">{[...new Set([String(row.status ?? ""), ...mod.statuses])].filter(Boolean).map((s) => <option key={s}>{s}</option>)}</select>}
                          {mod.publishable && <button className="btn btn-ghost !min-h-9 !px-3 text-xs" onClick={() => act.mutate({ id, kind: "publish", value: String(!(row.published === true || row.status === "PUBLISHED")) })}>{row.published === true || row.status === "PUBLISHED" ? "Unpublish" : "Publish"}</button>}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {act.isError && <p role="alert" className="p-3 text-sm text-red-800">Action failed: {(act.error as Error).message}</p>}
      </div>

      {data && pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm"><button className="btn btn-ghost !min-h-10" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {pages} · {data.total} records</span><button className="btn btn-ghost !min-h-10" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>
      )}
    </section>
  );
}

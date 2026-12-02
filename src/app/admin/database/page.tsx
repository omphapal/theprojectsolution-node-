"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { api, qs } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { normalizePage } from "@/lib/api/services";
import { cell } from "@/components/admin/DataTable";

type Row = Record<string, unknown>;
const MASK = /password|secret|token|hash|otp|key/i;

/**
 * Read-only application data browser. Table list, masking and role limits are enforced by Spring Boot;
 * the browser never talks to MySQL and there is no SQL console.
 */
export default function DatabaseExplorer() {
  const [table, setTable] = useState<string>("");
  const [page, setPage] = useState(1);
  const [q, setQ] = useState(""); const [term, setTerm] = useState("");
  const [sel, setSel] = useState<Row | null>(null);

  const tables = useQuery({ queryKey: ["db", "tables"], queryFn: async () => { const r = await api.get<(string | { name: string })[]>(E.adminDbTables); if (!r.ok) throw Object.assign(new Error(r.error), { status: r.status }); return r.data.map((t) => (typeof t === "string" ? t : t.name)); } });
  const rows = useQuery({
    queryKey: ["db", table, page, term], enabled: !!table,
    queryFn: async () => { const r = await api.get<unknown>(E.adminDbRecords(table) + qs({ page, pageSize: 25, q: term })); if (!r.ok) throw new Error(r.error); return normalizePage<Row>(r.data, page, 25); },
  });
  const cols = rows.data?.items[0] ? Object.keys(rows.data.items[0]).slice(0, 8) : [];
  const pages = rows.data ? Math.max(1, Math.ceil(rows.data.total / rows.data.pageSize)) : 1;

  return (
    <section>
      <h1 className="text-3xl">Database explorer</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate-soft">Read-only view of authorised application tables. Sensitive columns are masked by the server. Edits are made in each module, not here.</p>

      {tables.error && <p role="alert" className="mt-6 rounded-xl bg-white p-6">{(tables.error as { status?: number }).status === 404 ? <>The backend does not expose <code className="font-mono">{E.adminDbTables}</code> yet (see docs/API_REQUIREMENTS.md).</> : (tables.error as { status?: number }).status === 403 ? "Your role cannot access the database explorer." : "Could not load tables."}</p>}

      {tables.data && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[14rem_1fr]">
          <ul className="max-h-[70vh] overflow-y-auto rounded-2xl bg-white p-2" aria-label="Tables">
            {tables.data.map((t) => <li key={t}><button onClick={() => { setTable(t); setPage(1); setTerm(""); setQ(""); setSel(null); }} aria-current={t === table} className={`w-full rounded-lg px-3 py-2 text-left font-mono text-sm ${t === table ? "bg-ink text-white" : "hover:bg-paper"}`}>{t}</button></li>)}
          </ul>
          <div className="min-w-0 rounded-2xl bg-white p-4">
            {!table ? <p className="p-6 text-slate-soft">Select a table.</p> : (<>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <form onSubmit={(e) => { e.preventDefault(); setPage(1); setTerm(q); }} role="search" className="flex gap-2"><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search records" placeholder="Search records" className="field !min-h-10 w-56" /><button className="btn btn-dark !min-h-10">Search</button></form>
                <a className="btn btn-ghost !min-h-10" href={`/backend${E.adminDbExport(table)}${qs({ q: term })}`}><Download size={15} aria-hidden /> Export CSV</a>
              </div>
              {rows.isLoading && <p className="p-6 text-slate-soft">Loading…</p>}
              {rows.error && <p role="alert" className="p-6 text-red-800">{(rows.error as Error).message}</p>}
              {rows.data && rows.data.items.length === 0 && <p className="p-6 text-slate-soft">No records.</p>}
              {rows.data && rows.data.items.length > 0 && (
                <div className="mt-4 overflow-x-auto"><table className="rtable w-full text-left text-sm"><thead><tr className="border-b hairline">{cols.map((c) => <th key={c} className="px-3 py-2 font-mono text-xs font-medium text-slate-soft">{c}</th>)}</tr></thead>
                  <tbody>{rows.data.items.map((r, i) => <tr key={i} onClick={() => setSel(r)} className="cursor-pointer border-b hairline last:border-0 hover:bg-paper/60">{cols.map((c) => <td key={c} data-label={c} className="px-3 py-2">{MASK.test(c) ? "••••••" : cell(r[c])}</td>)}</tr>)}</tbody></table></div>
              )}
              {rows.data && pages > 1 && <div className="mt-4 flex items-center justify-between text-sm"><button className="btn btn-ghost !min-h-10" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {pages} · {rows.data.total} rows</span><button className="btn btn-ghost !min-h-10" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>}
            </>)}
          </div>
        </div>
      )}

      {sel && (
        <div role="dialog" aria-modal="true" aria-label="Record detail" className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" onClick={() => setSel(null)}>
          <div className="max-h-[85dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between"><h2 className="text-xl">Record detail</h2><button className="btn btn-ghost !min-h-10" onClick={() => setSel(null)}>Close</button></div>
            <dl className="mt-4 divide-y hairline">{Object.entries(sel).map(([k, v]) => <div key={k} className="grid gap-1 py-2 sm:grid-cols-[12rem_1fr]"><dt className="font-mono text-xs text-slate-soft">{k}</dt><dd className="break-words text-sm">{MASK.test(k) ? "••••••" : typeof v === "object" && v ? JSON.stringify(v) : cell(v)}</dd></div>)}</dl>
          </div>
        </div>
      )}
    </section>
  );
}

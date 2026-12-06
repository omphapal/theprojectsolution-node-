"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Search, X } from "lucide-react";
import { api, qs } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { BarList, StatTile, fmt } from "@/components/admin/charts";
import { TRACKS } from "@/lib/catalogue";
import { Confirm, Help } from "@/components/admin/ui";

type Stats = {
  totalLeads: number; leadsLast7Days: number; totalEnquiries: number; byStatus: Record<string, number>; iotEnquiries: number; customRequests: number;
  topProjects: { title: string; slug?: string; n: number }[]; topDomains: { domain: string; name: string; n: number }[];
  catalogueUnlocks: number; unlocksLast7Days: number; projectEnquiries: number; leadsWhoViewed: number; projectViews: number;
  topViewed: { title: string; slug: string; domain?: string; leads: number; views: number }[]; unlockSources: { domain: string; name: string; n: number }[];
};
type Row = {
  id: number; name: string; mobile: string; email?: string; course: string; college?: string; interests: number; latestProject: string; latestStatus: string; latestAt: string;
  kinds?: string; domains?: string; viewed?: number; nextFollowUp?: string; latestSource?: string;
};
type View = { slug: string; title: string; domain?: string; kind: string; views: number; firstViewedAt: string; lastViewedAt: string };
type Interest = {
  id: number; referenceId: string; kind: string; projectTitle: string; projectSlug?: string; domain?: string; status: string; requirements?: string;
  submission: string | Record<string, unknown>; internalNotes?: string; createdAt: string; followUpOn?: string;
  history: { fromStatus?: string; toStatus: string; note?: string; actor: string; createdAt: string }[];
};
type Lead = { id: number; name: string; mobile: string; email?: string; course: string; college?: string; academicYear?: string; createdAt: string; lastActivityAt: string; consentAt: string; interests: Interest[]; views?: View[]; shareActivity?: boolean; shareActivityAt?: string };

const STATUSES = ["NEW", "CONTACTED", "PENDING", "COMPLETED", "CLOSED"] as const;
const STATUS_STYLE: Record<string, string> = { NEW: "bg-ember-soft text-ember-ink", CONTACTED: "bg-violet-soft text-violet-ink", PENDING: "bg-paper-2 text-ink-2", COMPLETED: "bg-moss/10 text-moss", CLOSED: "bg-line text-muted" };
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");
const unwrap = async <T,>(p: Promise<{ ok: true; data: T } | { ok: false; error: string; status: number }>) => { const r = await p; if (!r.ok) throw Object.assign(new Error(r.error), { status: r.status }); return r.data; };
const KIND: Record<string, { label: string; cls: string }> = {
  CATALOGUE: { label: "Catalogue unlock", cls: "bg-violet-soft text-violet-ink" },
  PROJECT: { label: "Project enquiry", cls: "bg-ember-soft text-ember-ink" },
  CUSTOM: { label: "Custom request", cls: "bg-moss/10 text-moss" },
};
const KindTag = ({ k }: { k: string }) => <span className={`t-meta inline-block rounded-full px-2 py-0.5 ${KIND[k]?.cls ?? "bg-paper-2"}`}>{KIND[k]?.label ?? k.toLowerCase()}</span>;
const Badge = ({ s }: { s: string }) => <span className={`t-meta inline-block rounded-full px-2.5 py-1 ${STATUS_STYLE[s] ?? "bg-paper-2"}`}>{s.toLowerCase()}</span>;

/** Leads and project enquiries. ADMIN only (the API refuses anyone else); every view and export is audit-logged. */
export default function LeadsPage() {
  const [f, setF] = useState({ q: "", domain: "", status: "", kind: "", from: "", to: "" });
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { const t = setTimeout(() => { setF((x) => ({ ...x, q })); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  // Opened from a notification (?ref=TPS-…): search for that reference.
  useEffect(() => { const ref = new URLSearchParams(window.location.search).get("ref"); if (ref) setQ(ref); }, []);

  const stats = useQuery({ queryKey: ["admin", "lead-stats"], queryFn: () => unwrap(api.get<Stats>(E.adminLeadStats)), refetchInterval: 60000 });
  const list = useQuery({ queryKey: ["admin", "leads", f, page], queryFn: () => unwrap(api.get<{ items: Row[]; total: number; pageSize: number }>(E.adminLeads + qs({ ...f, page, pageSize: 25 }))) });
  const s = stats.data;
  const exportHref = `/backend${E.adminLeadsExport}${qs(f)}`;
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="font-display text-3xl font-semibold tracking-tight">Students &amp; leads</h1><p className="mt-1 text-sm text-muted">Students who left their name and number: catalogue unlocks, project enquiries and custom requests, newest first. Anonymous website visitors are never listed here; they only appear as totals in Visitors &amp; analytics.</p></div>
        <a href={exportHref} className="btn btn-ghost btn-sm"><Download size={16} aria-hidden /> Export CSV</a>
      </div>

      {stats.error && <p role="alert" className="mt-6 rounded-2xl border border-line bg-card p-5">Could not load statistics: {(stats.error as Error).message}</p>}
      {s && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
            <StatTile label="Total leads" value={fmt(s.totalLeads)} hint={`${fmt(s.leadsLast7Days)} in 7 days`} />
            {STATUSES.slice(0, 4).map((st) => <StatTile key={st} label={`${st.charAt(0)}${st.slice(1).toLowerCase()}`} value={fmt(Number(s.byStatus[st] ?? 0))} />)}
            <StatTile label="All enquiries" value={fmt(s.totalEnquiries)} />
            <StatTile label="IoT & hardware" value={fmt(s.iotEnquiries)} />
            <StatTile label="Custom requests" value={fmt(s.customRequests)} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile label="Catalogue unlocks" value={fmt(s.catalogueUnlocks)} hint={`${fmt(s.unlocksLast7Days)} in 7 days`} />
            <StatTile label="Project enquiries" value={fmt(s.projectEnquiries)} />
            <StatTile label="Leads who opened projects" value={fmt(s.leadsWhoViewed)} />
            <StatTile label="Project detail views" value={fmt(Number(s.projectViews))} hint="by unlocked leads" />
          </div>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <BarList title="Most opened projects (after unlocking)" rows={s.topViewed.map((p) => ({ label: p.title, value: Number(p.leads) }))} empty="No project opened yet." />
            <BarList title="Unlocks by domain" rows={s.unlockSources.map((d) => ({ label: d.name, value: Number(d.n) }))} empty="No catalogue unlocks yet." />
            <BarList title="Most requested projects" rows={s.topProjects.map((p) => ({ label: p.title, value: Number(p.n) }))} empty="No project enquiries yet." />
            <BarList title="All enquiries by domain" rows={s.topDomains.map((d) => ({ label: d.name, value: Number(d.n) }))} empty="No enquiries yet." />
          </div>
        </>
      )}

      <div className="mt-6 grid gap-2 rounded-2xl border border-line bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))]">
        <label className="relative min-w-0"><span className="sr-only">Search name, mobile, email, project or reference</span><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden /><input className="field !pl-9" placeholder="Name, mobile, project, reference…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <label className="min-w-0"><span className="sr-only">Domain</span><select className="field" value={f.domain} onChange={(e) => { setF({ ...f, domain: e.target.value }); setPage(1); }}><option value="">All domains</option>{Object.values(TRACKS).map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></label>
        <label className="min-w-0"><span className="sr-only">Status</span><select className="field" value={f.status} onChange={(e) => { setF({ ...f, status: e.target.value }); setPage(1); }}><option value="">All statuses</option>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="min-w-0"><span className="sr-only">Type</span><select className="field" value={f.kind} onChange={(e) => { setF({ ...f, kind: e.target.value }); setPage(1); }}><option value="">All types</option><option value="CATALOGUE">Catalogue unlock</option><option value="PROJECT">Project enquiry</option><option value="CUSTOM">Custom request</option></select></label>
        <label className="min-w-0"><span className="sr-only">From date</span><input type="date" className="field" value={f.from} onChange={(e) => { setF({ ...f, from: e.target.value }); setPage(1); }} /></label>
        <label className="min-w-0"><span className="sr-only">To date</span><input type="date" className="field" value={f.to} onChange={(e) => { setF({ ...f, to: e.target.value }); setPage(1); }} /></label>
      </div>

      {list.isLoading && <div className="skeleton mt-4 h-48 rounded-2xl" aria-busy="true" />}
      {list.error && <p role="alert" className="mt-4 rounded-2xl border border-line bg-card p-5">Could not load leads: {(list.error as Error).message}</p>}
      {list.data && (
        list.data.items.length === 0 ? <p className="mt-4 rounded-2xl border border-line bg-card p-6 text-sm text-muted">No enquiries match these filters.</p> : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-card">
            <table className="rtable w-full text-left text-sm">
              <caption className="sr-only">Leads ({list.data.total})</caption>
              <thead><tr className="border-b border-line text-muted">{["Name", "Mobile", "Course", "Came through", "Latest", "Status", "Opened", "Last enquiry", "Follow-up"].map((c) => <th key={c} scope="col" className="px-4 py-2.5 font-medium">{c}</th>)}</tr></thead>
              <tbody>{list.data.items.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0 hover:bg-paper/60">
                  <td data-label="Name" className="px-4 py-2.5"><button type="button" className="link text-left font-medium" onClick={() => setOpen(r.id)}>{r.name}</button>{r.email && <span className="block text-xs text-muted">{r.email}</span>}</td>
                  <td data-label="Mobile" className="px-4 py-2.5 tabular-nums"><a className="link" href={`https://wa.me/${r.mobile.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">{r.mobile}</a></td>
                  <td data-label="Course" className="px-4 py-2.5">{r.course}{r.college && <span className="block text-xs text-muted">{r.college}</span>}</td>
                  <td data-label="Came through" className="px-4 py-2.5"><span className="flex flex-wrap gap-1">{(r.kinds ?? "").split(",").filter(Boolean).map((k) => <KindTag key={k} k={k} />)}</span>{r.domains && <span className="mt-1 block text-xs text-muted">{r.domains.split(",").map((d) => TRACKS[d]?.short ?? d).join(" · ")}</span>}</td>
                  <td data-label="Latest" className="max-w-xs px-4 py-2.5 [overflow-wrap:anywhere]">{r.latestProject}<span className="block text-xs text-muted">{r.interests} {r.interests === 1 ? "submission" : "submissions"}</span></td>
                  <td data-label="Status" className="px-4 py-2.5"><Badge s={r.latestStatus} /></td>
                  <td data-label="Opened" className="px-4 py-2.5 tabular-nums" title="Projects this lead opened after unlocking">{r.viewed ?? 0}</td>
                  <td data-label="Last enquiry" className="px-4 py-2.5 text-muted">{when(r.latestAt)}</td>
                  <td data-label="Follow-up" className={`px-4 py-2.5 ${r.nextFollowUp && r.nextFollowUp <= new Date().toISOString().slice(0, 10) ? "font-medium text-ember-ink" : "text-muted"}`}>{r.nextFollowUp ? new Date(r.nextFollowUp + "T00:00:00").toLocaleDateString("en-IN", { dateStyle: "medium" }) : "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )
      )}
      {list.data && pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm"><span className="text-muted">Page {page} of {pages} · {fmt(list.data.total)} leads</span>
          <span className="flex gap-2"><button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></span>
        </div>
      )}
      {open !== null && <LeadPanel id={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function LeadPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient();
  const lead = useQuery({ queryKey: ["admin", "lead", id], queryFn: () => unwrap(api.get<Lead>(E.adminLead(id))) });
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);
  const l = lead.data;
  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="lead-h">
      <div className="absolute inset-0 bg-night/50" onClick={onClose} aria-hidden />
      <div className="absolute inset-y-0 right-0 w-full max-w-2xl overflow-y-auto bg-paper p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0"><p className="t-meta text-muted">Lead #{id}</p><h2 id="lead-h" className="t-h3 mt-1 [overflow-wrap:anywhere]">{l?.name ?? "Loading…"}</h2></div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line-strong"><X size={18} /></button>
        </div>
        {lead.error && <p role="alert" className="mt-4">Could not load: {(lead.error as Error).message}</p>}
        {l && (
          <>
            <dl className="mt-5 grid gap-x-6 gap-y-3 rounded-2xl border border-line bg-card p-5 text-sm sm:grid-cols-2">
              {([["Mobile / WhatsApp", l.mobile], ["Email", l.email], ["Course", l.course], ["College", l.college], ["Academic year", l.academicYear], ["First enquiry", when(l.createdAt)], ["Last activity", when(l.lastActivityAt)], ["Consent given", when(l.consentAt)]] as const).map(([k, v]) => (
                <div key={k} className="min-w-0"><dt className="t-meta text-muted">{k}</dt><dd className="mt-0.5 [overflow-wrap:anywhere]">{v || "—"}</dd></div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-muted">{l.shareActivity ? `The student allowed us to see which projects they open (since ${when(l.shareActivityAt)}).` : "The student has not allowed us to see which projects they open, so none are recorded."}</p>
            <div className="mt-3 flex flex-wrap gap-2"><a className="btn btn-wa btn-sm" href={`https://wa.me/${l.mobile.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">WhatsApp</a><a className="btn btn-ghost btn-sm" href={`tel:${l.mobile}`}>Call</a>{l.email && <a className="btn btn-ghost btn-sm" href={`mailto:${l.email}`}>Email</a>}</div>
            <h3 className="t-meta mt-8 text-muted">Projects opened after unlocking ({l.views?.length ?? 0})</h3>
            {l.views?.length ? (
              <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-card text-sm">
                {l.views.map((v) => (
                  <li key={v.slug} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5">
                    <span className="min-w-0 [overflow-wrap:anywhere]"><Link className="link" href={`/projects/${v.slug}`} target="_blank">{v.title}</Link><span className="block text-xs text-muted">{TRACKS[v.domain ?? ""]?.label ?? v.domain}{v.kind === "TOPIC" ? " · idea" : ""}</span></span>
                    <span className="text-xs text-muted tabular-nums">{v.views}× · last {when(v.lastViewedAt)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-muted">No project opened yet.</p>}
            <h3 className="t-meta mt-8 text-muted">Submissions ({l.interests.length})</h3>
            <ul className="mt-3 space-y-4">{l.interests.map((i) => <InterestCard key={i.id} i={i} onSaved={() => { void qc.invalidateQueries({ queryKey: ["admin"] }); }} />)}</ul>
            <PrivacyTools l={l} onDone={(erased) => { void qc.invalidateQueries({ queryKey: ["admin"] }); if (erased) onClose(); }} />
          </>
        )}
      </div>
    </div>
  );
}

function InterestCard({ i, onSaved }: { i: Interest; onSaved: () => void }) {
  const [status, setStatus] = useState(i.status);
  const [note, setNote] = useState("");
  const [notes, setNotes] = useState(i.internalNotes ?? "");
  const [msg, setMsg] = useState("");
  const [follow, setFollow] = useState(i.followUpOn ?? "");
  const submission = typeof i.submission === "string" ? (() => { try { return JSON.parse(i.submission as string); } catch { return {}; } })() : i.submission;
  async function save() {
    setMsg("Saving…");
    const r = await api.patch(E.adminInterest(i.id), { status, note, internalNotes: notes, ...(follow !== (i.followUpOn ?? "") ? { followUpOn: follow || null } : {}) });
    setMsg(r.ok ? "Saved" : `Could not save: ${r.error}`);
    if (r.ok) { setNote(""); onSaved(); }
  }
  return (
    <li className="rounded-2xl border border-line bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="t-meta flex flex-wrap items-center gap-2 text-muted"><KindTag k={i.kind} /> {i.referenceId} · {when(i.createdAt)}</p>
          <p className="mt-1 font-semibold [overflow-wrap:anywhere]">{i.projectSlug ? <Link className="link" href={`/projects/${i.projectSlug}`} target="_blank">{i.projectTitle}</Link> : i.projectTitle}</p>
          {i.domain && <p className="text-sm text-muted">{TRACKS[i.domain]?.label ?? i.domain}</p>}
          {typeof submission.unlockedFrom === "string" && <p className="text-xs text-muted">Unlocked from {submission.unlockedFrom}</p>}
        </div>
        <Badge s={i.status} />
      </div>
      {i.requirements && <p className="mt-3 whitespace-pre-line rounded-xl bg-paper p-3 text-sm [overflow-wrap:anywhere]">{i.requirements}</p>}
      <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">Original submission</summary><pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-xl bg-paper p-3 text-xs [overflow-wrap:anywhere]">{JSON.stringify(submission, null, 2)}</pre></details>
      <div className="mt-4 grid gap-3 sm:grid-cols-[10rem_1fr]">
        <label className="min-w-0"><span className="label">Status</span><select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="min-w-0"><span className="label">Note for this update (history)</span><input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sent abstract on WhatsApp" /></label>
      </div>
      <label className="mt-3 block max-w-xs"><span className="label">Follow-up reminder</span><input type="date" className="field" value={follow} onChange={(e) => setFollow(e.target.value)} /></label>
      <label className="mt-3 block"><span className="label">Internal notes</span><textarea className="field" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="mt-3 flex items-center gap-3"><button type="button" className="btn btn-primary btn-sm" onClick={() => void save()}>Save</button><span className="text-sm text-muted" role="status">{msg}</span></div>
      {i.history.length > 0 && (
        <ol className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs text-muted">
          {i.history.map((h, k) => <li key={k}>{when(h.createdAt)} · {h.actor}: {h.fromStatus && h.fromStatus !== h.toStatus ? `${h.fromStatus.toLowerCase()} → ` : ""}{h.toStatus.toLowerCase()}{h.note ? ` — ${h.note}` : ""}</li>)}
        </ol>
      )}
    </li>
  );
}

/** Correct a student's details or erase them completely (their request, after checking who is asking). Both are audit-logged. */
function PrivacyTools({ l, onDone }: { l: Lead; onDone: (erased: boolean) => void }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState({ name: l.name, email: l.email ?? "", college: l.college ?? "" });
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  async function save() {
    setMsg("Saving…");
    const r = await api.patch(E.adminLead(l.id), v);
    setMsg(r.ok ? "Saved" : `Could not save: ${r.error}`);
    if (r.ok) { setEditing(false); onDone(false); }
  }
  async function erase() {
    setBusy(true);
    const r = await api.del(E.adminLead(l.id));
    setBusy(false); setConfirm(false);
    if (r.ok) onDone(true); else setMsg(`Could not delete: ${r.error}`);
  }
  return (
    <div className="mt-8 rounded-2xl border border-line bg-card p-5">
      <h3 className="font-semibold">Student data requests</h3>
      <Help>Use these when the student asks you to fix or delete their details. Check it is really them first, e.g. by messaging the number on file.</Help>
      {editing ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="min-w-0"><span className="label">Full name</span><input className="field" value={v.name} maxLength={120} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
          <label className="min-w-0"><span className="label">Email</span><input className="field" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></label>
          <label className="min-w-0"><span className="label">College</span><input className="field" value={v.college} onChange={(e) => setV({ ...v, college: e.target.value })} /></label>
          <div className="flex gap-2 sm:col-span-3"><button type="button" className="btn btn-primary btn-sm" onClick={() => void save()}>Save corrections</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button></div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>Correct details</button>
          <button type="button" className="btn btn-ghost btn-sm text-red-800" onClick={() => setConfirm(true)}>Delete this student&rsquo;s data</button>
        </div>
      )}
      <p className="mt-2 text-sm text-muted" role="status">{msg}</p>
      <Confirm open={confirm} danger busy={busy} title={`Delete all data for ${l.name}?`} confirmLabel="Delete permanently" onCancel={() => setConfirm(false)} onConfirm={() => void erase()}>
        Their contact details, every submission, notes and the projects they opened are erased. This cannot be undone. The mobile number is not kept.
      </Confirm>
    </div>
  );
}

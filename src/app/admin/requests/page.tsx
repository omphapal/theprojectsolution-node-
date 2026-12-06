"use client";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Download, MessageCircle, Search, X } from "lucide-react";
import { api, qs } from "@/lib/api/client";
import { TRACKS } from "@/lib/catalogue";
import { waUrl } from "@/lib/whatsapp";
import { RequestDetail } from "@/components/admin/DataTable";
import { Empty, Help, PageHead, Problem, REQUEST_STATUS, StatusPill, Toast, day, domainName, unwrap, useFlash, when } from "@/components/admin/ui";

type Item = { id: number; referenceId: string; name: string; mobile: string; email?: string; status: string; domain?: string; createdAt: string; followUpOn?: string; projectName?: string; files: number; notes: number };
type ListResult = { items: Item[]; total: number; page: number; pageSize: number; byStatus: Record<string, number>; followUpsDue: number };
type Note = { id: number; body: string; author: string; createdAt: string };
type History = { fromStatus?: string; toStatus: string; note?: string; actor: string; createdAt: string };
type Detail = Record<string, unknown> & {
  id: number; referenceId: string; name: string; mobile: string; email?: string; status: string; projectName?: string; idea?: string; category?: string; domain?: string;
  technologies?: string[]; requirements?: string; startingPoint?: string; websiteUrl?: string; githubUrl?: string; baseProject?: string;
  advanced?: { deadline?: string; budget?: string; hardware?: string; deliverables?: string[] }; followUpOn?: string; notes: Note[]; history: History[]; createdAt: string;
};

const EMPTY = { q: "", status: "", domain: "", from: "", to: "", followUpDue: "" };

export default function RequestsPage() {
  return <Suspense fallback={<p className="text-muted">Loading…</p>}><Requests /></Suspense>;
}

/** Custom project requests: find, read, contact, take notes, move through the workflow, export. */
function Requests() {
  const params = useSearchParams();
  const router = useRouter();
  const [f, setF] = useState(() => ({ ...EMPTY, q: params.get("ref") ?? "", status: params.get("status") ?? "", followUpDue: params.get("followUpDue") ?? "" }));
  const [typed, setTyped] = useState(f.q);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<number | null>(null);
  useEffect(() => { const t = setTimeout(() => { setF((x) => (x.q === typed ? x : { ...x, q: typed })); setPage(1); }, 300); return () => clearTimeout(t); }, [typed]);

  const list = useQuery({ queryKey: ["admin", "requests", f, page], queryFn: () => unwrap(api.get<ListResult>("/admin/custom-requests" + qs({ ...f, page, pageSize: 25 }))) });
  // Arriving from a notification (?ref=…): open that request straight away.
  const ref = params.get("ref");
  useEffect(() => {
    if (!ref || !list.data) return;
    const hit = list.data.items.find((i) => i.referenceId === ref);
    if (hit) { setOpenId(hit.id); router.replace("/admin/requests"); }
  }, [ref, list.data, router]);

  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  const set = (k: keyof typeof EMPTY, v: string) => { setF((x) => ({ ...x, [k]: v })); setPage(1); };
  const filtered = Object.entries(f).some(([, v]) => v);

  return (
    <section>
      <PageHead title="Project requests" lead="Requests sent through the “Request a project” form. Click a row to read everything the student sent."
        actions={<a href={`/backend/admin/custom-requests/export.csv${qs(f)}`} className="btn btn-ghost !min-h-11"><Download size={17} aria-hidden /> Download as spreadsheet (CSV)</a>} />

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        <button type="button" onClick={() => set("status", "")} aria-pressed={!f.status} className={`min-h-10 rounded-full px-4 text-sm ${!f.status ? "bg-navy text-white" : "bg-white"}`}>All</button>
        {REQUEST_STATUS.map((s) => (
          <button key={s.v} type="button" onClick={() => set("status", f.status === s.v ? "" : s.v)} aria-pressed={f.status === s.v} title={s.help}
            className={`min-h-10 rounded-full px-4 text-sm ${f.status === s.v ? "bg-navy text-white" : "bg-white"}`}>{s.label}{d?.byStatus?.[s.v] ? ` (${d.byStatus[s.v]})` : ""}</button>
        ))}
        <button type="button" onClick={() => set("followUpDue", f.followUpDue ? "" : "true")} aria-pressed={!!f.followUpDue} className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm ${f.followUpDue ? "bg-ember text-white" : "bg-white"}`}><CalendarClock size={15} aria-hidden /> Follow-up due{d?.followUpsDue ? ` (${d.followUpsDue})` : ""}</button>
      </div>

      <div className="mt-3 grid gap-3 rounded-2xl bg-white p-4 md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
        <label className="text-sm"><span className="mb-1 block text-muted">Search</span><span className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden /><input className="field !pl-9" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Name, reference, project, phone or email" /></span></label>
        <label className="text-sm"><span className="mb-1 block text-muted">Domain</span><select className="field" value={f.domain} onChange={(e) => set("domain", e.target.value)}><option value="">All domains</option>{Object.values(TRACKS).map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></label>
        <label className="text-sm"><span className="mb-1 block text-muted">From date</span><input type="date" className="field" value={f.from} onChange={(e) => set("from", e.target.value)} /></label>
        <label className="text-sm"><span className="mb-1 block text-muted">To date</span><input type="date" className="field" value={f.to} onChange={(e) => set("to", e.target.value)} /></label>
        <div className="flex items-end">{filtered && <button type="button" className="btn btn-ghost !min-h-11" onClick={() => { setF(EMPTY); setTyped(""); setPage(1); }}><X size={16} aria-hidden /> Clear</button>}</div>
      </div>

      {list.isError && <Problem error={list.error} what="load project requests" />}
      {list.isLoading && <p className="mt-6 text-muted">Loading…</p>}
      {d && d.items.length === 0 && <div className="mt-4"><Empty title={filtered ? "No requests match these filters" : "No project requests yet"}>{filtered ? "Try clearing the filters." : "When a student sends the “Request a project” form, the request appears here."}</Empty></div>}
      {d && d.items.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-2xl bg-white">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Student</th><th className="px-4 py-3">Project</th><th className="px-4 py-3">WhatsApp</th><th className="px-4 py-3">Domain</th><th className="px-4 py-3">Received</th><th className="px-4 py-3">Status</th></tr></thead>
            <tbody>
              {d.items.map((r) => (
                <tr key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer border-b border-line/60 last:border-0 hover:bg-paper-2">
                  <td className="px-4 py-3 font-mono text-xs"><button type="button" className="underline" onClick={(e) => { e.stopPropagation(); setOpenId(r.id); }}>{r.referenceId}</button></td>
                  <td className="px-4 py-3 font-medium">{r.name}</td>
                  <td className="max-w-64 px-4 py-3"><span className="line-clamp-2">{r.projectName || "—"}</span>{(r.files > 0 || r.notes > 0) && <span className="text-xs text-muted">{r.files > 0 ? `${r.files} file${r.files === 1 ? "" : "s"}` : ""}{r.files > 0 && r.notes > 0 ? " · " : ""}{r.notes > 0 ? `${r.notes} note${r.notes === 1 ? "" : "s"}` : ""}</span>}</td>
                  <td className="whitespace-nowrap px-4 py-3">{r.mobile}</td>
                  <td className="px-4 py-3">{domainName(r.domain)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{when(r.createdAt)}{r.followUpOn && <span className="block text-xs text-ember-ink">Follow up {day(r.followUpOn)}</span>}</td>
                  <td className="px-4 py-3"><StatusPill status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {d && pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm"><span className="text-muted">{d.total} requests · page {page} of {pages}</span>
          <span className="flex gap-2"><button type="button" className="btn btn-ghost !min-h-10" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button type="button" className="btn btn-ghost !min-h-10" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></span></div>
      )}
      <Help>Student files are private: they open only for signed-in admins and are never put into WhatsApp messages. Every time a request is opened or exported it is recorded in the audit history.</Help>
      {openId !== null && <RequestPanel id={openId} onClose={() => setOpenId(null)} />}
    </section>
  );
}

function RequestPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);
  const [tone, setTone] = useState<"ok" | "error">("ok");
  const flash = useFlash();
  const say = (m: string, t: "ok" | "error" = "ok") => { setTone(t); flash(setToast, m); };
  const q = useQuery({ queryKey: ["admin", "request", id], queryFn: () => unwrap(api.get<Detail>(`/admin/custom-requests/${id}`)) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "request", id] }); qc.invalidateQueries({ queryKey: ["admin", "requests"] }); qc.invalidateQueries({ queryKey: ["admin", "dashboard"] }); };
  const [status, setStatus] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [note, setNote] = useState("");
  const [follow, setFollow] = useState<string | null>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);

  const changeStatus = useMutation({
    mutationFn: () => unwrap(api.patch(`/admin/custom-requests/${id}/status`, { status, note: statusNote.trim() || undefined })),
    onSuccess: () => { setStatusNote(""); setStatus(""); refresh(); say("Status updated"); }, onError: (e) => say(`Not saved: ${(e as Error).message}`, "error"),
  });
  const addNote = useMutation({
    mutationFn: () => unwrap(api.post("/admin/notes", { subjectType: "CUSTOM_REQUEST", subjectId: id, body: note })),
    onSuccess: () => { setNote(""); refresh(); say("Note saved"); }, onError: (e) => say(`Not saved: ${(e as Error).message}`, "error"),
  });
  const saveFollow = useMutation({
    mutationFn: (v: string) => unwrap(api.patch(`/admin/custom-requests/${id}`, { followUpOn: v || null })),
    onSuccess: () => { refresh(); setFollow(null); say("Follow-up date saved"); }, onError: (e) => say(`Not saved: ${(e as Error).message}`, "error"),
  });

  const r = q.data;
  const digits = r?.mobile?.replace(/\D/g, "") ?? "";
  // Only a greeting with the reference: no files, links or private details go into WhatsApp.
  const wa = r ? waUrl(`Hello ${r.name.split(" ")[0]}, this is The Project Solution about your project request ${r.referenceId}${r.projectName ? ` (“${r.projectName}”)` : ""}.`, digits) : "#";
  const facts: [string, React.ReactNode][] = r ? [
    ["Project name", r.projectName], ["Category", r.category], ["Domain", domainName(r.domain)], ["Technologies", r.technologies?.join(", ")],
    ["Starting point", r.startingPoint === "existing" ? "Has an existing project to improve" : r.startingPoint === "scratch" ? "Starting from scratch" : undefined],
    ["Services needed", r.advanced?.deliverables?.join(", ")], ["Deadline", r.advanced?.deadline], ["Budget", r.advanced?.budget], ["Hardware", r.advanced?.hardware],
    ["Based on catalogue project", r.baseProject], ["Student's website", r.websiteUrl && /^https?:\/\//.test(r.websiteUrl) ? <a className="underline" href={r.websiteUrl} target="_blank" rel="noopener noreferrer nofollow">{r.websiteUrl}</a> : undefined],
  ] : [];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/35" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label="Project request details" onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-3xl overflow-y-auto bg-[#f7f8fa] p-5 shadow-2xl md:p-8">
        <div className="flex items-start justify-between gap-3">
          <div>{r && <><p className="font-mono text-xs text-muted">{r.referenceId} · received {when(r.createdAt)}</p><h2 className="mt-1 text-2xl font-semibold">{r.projectName || "Project request"}</h2><div className="mt-2"><StatusPill status={r.status} /></div></>}</div>
          <button type="button" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white" aria-label="Close"><X size={20} /></button>
        </div>
        {q.isError && <Problem error={q.error} what="open this request" />}
        {q.isLoading && <p className="mt-6 text-muted">Loading…</p>}
        {r && (<>
          <div className="mt-5 grid gap-4 rounded-2xl bg-white p-5 sm:grid-cols-2">
            <div><p className="text-xs uppercase tracking-wide text-muted">Student</p><p className="text-lg font-medium">{r.name}</p><p>{r.mobile}</p>{r.email && <p><a className="underline" href={`mailto:${r.email}`}>{r.email}</a></p>}</div>
            <div className="flex flex-col gap-2 sm:items-end">
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn !min-h-11 bg-[#1f8f4e] text-white hover:bg-[#187a41]"><MessageCircle size={18} aria-hidden /> Message on WhatsApp</a>
              <p className="text-xs text-muted sm:text-right">Opens WhatsApp with a short greeting. You send it yourself.</p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl bg-white p-5">
            <h3 className="font-semibold">What the student wants</h3>
            {r.idea && <p className="mt-2 whitespace-pre-line [overflow-wrap:anywhere]">{r.idea}</p>}
            {r.requirements && <><p className="mt-4 text-sm font-semibold">Additional requirements</p><p className="whitespace-pre-line [overflow-wrap:anywhere]">{r.requirements}</p></>}
            <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="[overflow-wrap:anywhere]">{v}</dd></div>)}</dl>
          </div>

          <div className="mt-4 rounded-2xl bg-white p-2"><RequestDetail row={r} /></div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <form className="rounded-2xl bg-white p-5" onSubmit={(e: FormEvent) => { e.preventDefault(); if (status) changeStatus.mutate(); }}>
              <h3 className="font-semibold">Change status</h3>
              <select className="field mt-3" value={status || r.status} onChange={(e) => setStatus(e.target.value)} aria-label="New status">
                {REQUEST_STATUS.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}
                {!REQUEST_STATUS.some((s) => s.v === r.status) && <option value={r.status} disabled>{r.status.toLowerCase()} (old status)</option>}
              </select>
              {status && <p className="mt-1 text-xs text-muted">{REQUEST_STATUS.find((s) => s.v === status)?.help}</p>}
              <textarea className="field mt-3" rows={2} maxLength={500} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder="Reason or note (optional, private)" aria-label="Status note" />
              <button className="btn btn-dark mt-3 !min-h-11 w-full" disabled={!status || status === r.status || changeStatus.isPending}>{changeStatus.isPending ? "Saving…" : "Save status"}</button>
            </form>
            <div className="rounded-2xl bg-white p-5">
              <h3 className="font-semibold">Follow-up reminder</h3>
              <p className="mt-1 text-sm text-muted">Pick a date to contact the student again. It shows on the dashboard when due.</p>
              <input type="date" className="field mt-3" value={follow ?? r.followUpOn ?? ""} onChange={(e) => setFollow(e.target.value)} aria-label="Follow-up date" />
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn btn-dark !min-h-11 flex-1" disabled={follow === null || saveFollow.isPending} onClick={() => saveFollow.mutate(follow ?? "")}>Save date</button>
                {r.followUpOn && <button type="button" className="btn btn-ghost !min-h-11" onClick={() => saveFollow.mutate("")}>Clear</button>}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-2xl bg-white p-5">
            <h3 className="font-semibold">Private notes</h3>
            <p className="mt-1 text-sm text-muted">Only admins see these. Notes cannot be edited later, so the history stays honest.</p>
            <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate(); }}>
              <textarea className="field" rows={3} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Called on 5 Dec, wants an Android app as well" aria-label="New note" />
              <button className="btn btn-dark mt-2 !min-h-11" disabled={!note.trim() || addNote.isPending}>{addNote.isPending ? "Saving…" : "Add note"}</button>
            </form>
            {r.notes.length === 0 ? <p className="mt-3 text-sm text-muted">No notes yet.</p> : (
              <ul className="mt-4 space-y-3">{r.notes.map((n) => <li key={n.id} className="rounded-xl bg-paper-2 p-3 text-sm"><p className="whitespace-pre-line [overflow-wrap:anywhere]">{n.body}</p><p className="mt-1 text-xs text-muted">{n.author} · {when(n.createdAt)}</p></li>)}</ul>
            )}
          </div>

          <div className="mt-4 rounded-2xl bg-white p-5">
            <h3 className="font-semibold">History</h3>
            <ol className="mt-3 space-y-2 text-sm">{r.history.map((h, i) => (
              <li key={i} className="flex flex-wrap gap-x-2"><span className="text-muted">{when(h.createdAt)}</span><span>{h.fromStatus ? <>Changed from <StatusPill status={h.fromStatus} /> to <StatusPill status={h.toStatus} /></> : "Request received"}</span><span className="text-muted">by {h.actor === "public" ? "the student" : h.actor}</span>{h.note && <span className="w-full text-ink-2">“{h.note}”</span>}</li>
            ))}</ol>
          </div>
        </>)}
        <Toast message={toast} tone={tone} />
      </aside>
    </div>
  );
}

"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Info } from "lucide-react";
import { TRACKS } from "@/lib/catalogue";
import type { ApiResult } from "@/lib/api/client";

/** Throws the API's own message so react-query shows it; nothing is treated as success unless the server said 2xx. */
export async function unwrap<T>(p: Promise<ApiResult<T>>): Promise<T> {
  const r = await p;
  if (!r.ok) throw Object.assign(new Error(r.error), { status: r.status });
  return r.data;
}

export const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");
export const day = (iso?: string | null) => (iso ? new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "—");
export const domainName = (d?: string | null) => (d ? TRACKS[d]?.label ?? d.replace(/-/g, " ") : "—");

/** Project request statuses in plain words, in workflow order. */
export const REQUEST_STATUS: { v: string; label: string; cls: string; help: string }[] = [
  { v: "NEW", label: "New", cls: "bg-ember-soft text-ember-ink", help: "Just arrived. Nobody has looked at it yet." },
  { v: "UNDER_REVIEW", label: "Under review", cls: "bg-violet-soft text-violet-ink", help: "You are reading the requirements." },
  { v: "CLARIFICATION", label: "Requirements clarification", cls: "bg-amber-100 text-amber-900", help: "Waiting for the student to answer your questions." },
  { v: "IN_PROGRESS", label: "In progress", cls: "bg-sky-100 text-sky-900", help: "Work has started." },
  { v: "COMPLETED", label: "Completed", cls: "bg-moss/10 text-moss", help: "Delivered to the student." },
  { v: "REJECTED", label: "Rejected", cls: "bg-line text-muted", help: "You will not take this project." },
];
const LEGACY: Record<string, { label: string; cls: string }> = { CLOSED: { label: "Closed", cls: "bg-line text-muted" } };
export const requestStatus = (s: string) => REQUEST_STATUS.find((x) => x.v === s) ?? { v: s, label: LEGACY[s]?.label ?? s.toLowerCase(), cls: LEGACY[s]?.cls ?? "bg-paper-2", help: "" };

export function StatusPill({ status }: { status: string }) {
  const s = requestStatus(status);
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${s.cls}`}>{s.label}</span>;
}

export function PageHead({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl"><h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>{lead && <p className="mt-1.5 text-[0.95rem] text-muted">{lead}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** A short "how this works" note so a non-technical admin is never guessing. */
export function Help({ children }: { children: ReactNode }) {
  return <p className="mt-4 flex gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950"><Info size={17} className="mt-0.5 shrink-0" aria-hidden /><span>{children}</span></p>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-12 text-center"><p className="text-lg font-semibold">{title}</p>{children && <div className="mx-auto mt-2 max-w-md text-sm text-muted">{children}</div>}</div>;
}

export function Problem({ error, what }: { error: unknown; what: string }) {
  const status = (error as { status?: number })?.status;
  const msg = status === 401 ? "Your session has ended. Refresh the page and sign in again." : status === 403 ? ((error as Error)?.message || "Your account does not have permission for this.") : status === 0 ? "The server could not be reached. Check that the backend is running, then refresh." : (error as Error)?.message;
  return <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">Could not {what}. {msg}</p>;
}

/**
 * A real confirmation step for anything that changes the live website or removes data. Uses the native <dialog>
 * so focus is trapped and Escape cancels.
 */
export function Confirm({ open, title, children, confirmLabel, danger, busy, onConfirm, onCancel }: {
  open: boolean; title: string; children?: ReactNode; confirmLabel: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onCancel(); }} className="w-[min(32rem,calc(100vw-2rem))] rounded-2xl p-0 backdrop:bg-black/40" aria-labelledby="confirm-title">
      <div className="p-6">
        <h2 id="confirm-title" className="text-xl font-semibold">{title}</h2>
        {children && <div className="mt-2 text-sm text-ink-2">{children}</div>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-ghost !min-h-11" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className={`btn !min-h-11 ${danger ? "bg-red-700 text-white hover:bg-red-800" : "btn-dark"}`} onClick={onConfirm} disabled={busy}>{busy ? "Working…" : confirmLabel}</button>
        </div>
      </div>
    </dialog>
  );
}

/** Polite live message after an action, e.g. "Saved". */
export function Toast({ message, tone = "ok" }: { message: string | null; tone?: "ok" | "error" }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2">
      {message && <p className={`rounded-full px-5 py-2.5 text-sm font-medium text-white shadow-lg ${tone === "ok" ? "bg-moss" : "bg-red-700"}`}>{message}</p>}
    </div>
  );
}

export function useFlash() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (set: (m: string | null) => void, m: string) => { set(m); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => set(null), 3500); };
}

"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { api } from "@/lib/api/client";
import { unwrap, when } from "./ui";

export type Notice = { id: number; kind: string; title: string; message?: string; link?: string; readAt?: string | null; createdAt: string };
export type Feed = { unread: number; items: Notice[] };
export const KIND_LABEL: Record<string, string> = { REQUEST: "Project request", ENQUIRY: "Contact message", LEAD: "New lead", STATUS: "Status change" };

/** Unread count in the top bar, checked every minute. Only shows what the server stored; nothing is sent outside the dashboard. */
export default function NotificationBell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const feed = useQuery({ queryKey: ["admin", "notifications", "bell"], queryFn: () => unwrap(api.get<Feed>("/admin/notifications/feed?limit=8")), refetchInterval: 60000 });
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const unread = feed.data?.unread ?? 0;
  const markAll = async () => { const r = await api.post("/admin/notifications/read-all", {}); if (r.ok) qc.invalidateQueries({ queryKey: ["admin", "notifications"] }); };
  const markOne = (id: number) => { api.post(`/admin/notifications/${id}/read`, {}).then(() => qc.invalidateQueries({ queryKey: ["admin", "notifications"] })); setOpen(false); };

  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="true" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative grid h-11 w-11 place-items-center rounded-full bg-white text-ink shadow-sm hover:bg-paper-2">
        <Bell size={19} aria-hidden />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[0.7rem] font-bold leading-5 text-white" data-testid="unread-count">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-13 z-40 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-white shadow-xl" role="region" aria-label="Latest notifications">
          <div className="flex items-center justify-between border-b border-line px-4 py-3"><p className="font-semibold">Notifications</p>{unread > 0 && <button type="button" className="text-sm text-violet-ink underline" onClick={markAll}>Mark all as read</button>}</div>
          {feed.isError && <p className="p-4 text-sm text-red-800">Could not load notifications.</p>}
          {feed.data && feed.data.items.length === 0 && <p className="p-6 text-center text-sm text-muted">Nothing yet. New project requests, messages and leads will appear here.</p>}
          <ul className="max-h-[60vh] overflow-y-auto">
            {feed.data?.items.map((n) => (
              <li key={n.id} className={`border-b border-line/60 last:border-0 ${n.readAt ? "" : "bg-ember-soft/30"}`}>
                <Link href={n.link ?? "/admin/notifications"} onClick={() => markOne(n.id)} className="block px-4 py-3 hover:bg-paper-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-muted">{KIND_LABEL[n.kind] ?? n.kind}{!n.readAt && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-red-600" aria-label="unread" />}</span>
                  <span className="mt-0.5 block text-sm font-medium">{n.title}</span>
                  {n.message && <span className="block text-sm text-muted">{n.message}</span>}
                  <span className="mt-1 block text-xs text-muted">{when(n.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/admin/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-sm font-medium hover:bg-paper-2">See all notifications</Link>
        </div>
      )}
    </div>
  );
}

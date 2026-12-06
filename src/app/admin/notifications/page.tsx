"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { KIND_LABEL, type Feed } from "@/components/admin/NotificationBell";
import { Empty, Help, PageHead, Problem, unwrap, when } from "@/components/admin/ui";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const feed = useQuery({ queryKey: ["admin", "notifications", "page", unreadOnly], queryFn: () => unwrap(api.get<Feed>(`/admin/notifications/feed?limit=100&unreadOnly=${unreadOnly}`)), refetchInterval: 60000 });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "notifications"] });
  const markAll = async () => { if ((await api.post("/admin/notifications/read-all", {})).ok) refresh(); };
  const markOne = async (id: number) => { if ((await api.post(`/admin/notifications/${id}/read`, {})).ok) refresh(); };
  return (
    <section>
      <PageHead title="Notifications" lead="Every new project request, contact message, lead and status change, newest first."
        actions={(feed.data?.unread ?? 0) > 0 ? <button type="button" className="btn btn-dark !min-h-11" onClick={markAll}>Mark all as read</button> : undefined} />
      <Help>Notifications only appear here in the dashboard. No WhatsApp message or email is sent automatically; contact students yourself from the request page. Notifications older than 180 days are removed.</Help>
      <label className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} /> Show unread only</label>
      {feed.isError && <Problem error={feed.error} what="load notifications" />}
      {feed.isLoading && <p className="mt-6 text-muted">Loading…</p>}
      {feed.data && feed.data.items.length === 0 && <div className="mt-4"><Empty title={unreadOnly ? "You're all caught up" : "No notifications yet"}>New project requests, contact messages and leads will appear here as soon as they are saved.</Empty></div>}
      <ul className="mt-4 space-y-2">
        {feed.data?.items.map((n) => (
          <li key={n.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${n.readAt ? "border-line bg-white" : "border-ember/40 bg-ember-soft/30"}`}>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">{KIND_LABEL[n.kind] ?? n.kind} · {when(n.createdAt)}</p>
              <p className="font-medium">{n.title}</p>
              {n.message && <p className="text-sm text-muted">{n.message}</p>}
            </div>
            <div className="flex gap-2">
              {n.link && <Link href={n.link} onClick={() => !n.readAt && markOne(n.id)} className="btn btn-ghost !min-h-10">Open</Link>}
              {!n.readAt && <button type="button" className="btn btn-ghost !min-h-10" onClick={() => markOne(n.id)}>Mark as read</button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Bell, CalendarClock, ClipboardList, FolderKanban, ImageIcon, PenSquare } from "lucide-react";
import { api } from "@/lib/api/client";
import { BarList, TrendChart, fmt } from "@/components/admin/charts";
import { Empty, Help, PageHead, Problem, StatusPill, domainName, unwrap, when } from "@/components/admin/ui";
import { OpsAlerts, type OpsAlert } from "@/components/admin/OpsAlerts";

type Dashboard = {
  cards: Record<"totalRequests" | "newRequests" | "pendingRequests" | "inProgress" | "completed" | "newEnquiries" | "newLeads" | "unreviewed" | "followUpsDue" | "publishedProjects" | "unreadNotifications" | "visitors30", number>;
  visitorTrend: { bucket: string; visitors: number }[];
  requestTrend: { bucket: string; requests: number; enquiries: number }[];
  popularDomains: { domain: string; count: number }[];
  conversion: { leads: number; contacted: number; completed: number; requests: number; requestsCompleted: number };
  recentRequests: { id: number; referenceId: string; name: string; projectName?: string; domain?: string; status: string; createdAt: string }[];
  alerts?: OpsAlert[];
};

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");

/** The admin's home: what needs attention today, then trends. Every number comes from the database; nothing is estimated. */
export default function AdminDashboard() {
  const q = useQuery({ queryKey: ["admin", "dashboard"], queryFn: () => unwrap(api.get<Dashboard>("/admin/dashboard")), refetchInterval: 60000 });
  const d = q.data;
  const card = (label: string, value: number | undefined, href: string, hint?: string, urgent?: boolean) => (
    <Link href={href} className={`group rounded-2xl border bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md ${urgent && value ? "border-ember/50" : "border-transparent"}`}>
      <span className={`block text-4xl font-semibold tracking-tight ${urgent && value ? "text-ember-ink" : ""}`}>{value === undefined ? "—" : fmt(value)}</span>
      <span className="mt-1 flex items-center justify-between text-sm text-muted">{label}<ArrowRight size={15} className="opacity-0 transition group-hover:opacity-100" aria-hidden /></span>
      {hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}
    </Link>
  );

  return (
    <section>
      <PageHead title="Dashboard" lead="What needs your attention, and how the website is doing." actions={<>
        <Link href="/admin/projects" className="btn btn-dark !min-h-11"><FolderKanban size={17} aria-hidden /> Add new project</Link>
        <Link href="/admin/site-content" className="btn btn-ghost !min-h-11"><PenSquare size={17} aria-hidden /> Edit website</Link>
      </>} />
      {q.isError && <Problem error={q.error} what="load the dashboard" />}
      {q.isLoading && <p className="mt-6 text-muted">Loading…</p>}

      {d && (<>
        <OpsAlerts alerts={d.alerts} />
        {(d.cards.unreviewed > 0 || d.cards.followUpsDue > 0) && (
          <div className="mt-6 flex flex-wrap gap-3 rounded-2xl border border-ember/40 bg-ember-soft/40 p-4 text-sm">
            {d.cards.unreviewed > 0 && <p className="flex items-center gap-2"><Bell size={17} aria-hidden /> <strong>{fmt(d.cards.unreviewed)}</strong> new item{d.cards.unreviewed === 1 ? "" : "s"} nobody has looked at yet.</p>}
            {d.cards.followUpsDue > 0 && <p className="flex items-center gap-2"><CalendarClock size={17} aria-hidden /> <strong>{fmt(d.cards.followUpsDue)}</strong> follow-up{d.cards.followUpsDue === 1 ? " is" : "s are"} due.</p>}
          </div>
        )}

        <h2 className="mt-8 text-lg font-semibold">Project requests</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {card("Total requests", d.cards.totalRequests, "/admin/requests")}
          {card("New, not reviewed", d.cards.newRequests, "/admin/requests?status=NEW", undefined, true)}
          {card("Pending (review or questions)", d.cards.pendingRequests, "/admin/requests?status=UNDER_REVIEW")}
          {card("In progress", d.cards.inProgress, "/admin/requests?status=IN_PROGRESS")}
          {card("Completed", d.cards.completed, "/admin/requests?status=COMPLETED")}
        </div>
        <h2 className="mt-8 text-lg font-semibold">Students and visitors</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {card("New enquiries", d.cards.newEnquiries, "/admin/leads", "Project enquiries and contact messages", true)}
          {card("New leads this week", d.cards.newLeads, "/admin/leads")}
          {card("Follow-ups due", d.cards.followUpsDue, "/admin/requests?followUpDue=true", undefined, true)}
          {card("Visitors (30 days)", d.cards.visitors30, "/admin/analytics", "Only visitors who allowed analytics")}
          {card("Projects on the website", d.cards.publishedProjects, "/admin/projects")}
        </div>

        <div className="mt-8 grid gap-5 xl:grid-cols-2">
          <div className="rounded-2xl bg-white p-5"><TrendChart label="Visitors per day (30 days)" points={d.visitorTrend.map((p) => ({ bucket: p.bucket, value: Number(p.visitors) }))} /></div>
          <div className="rounded-2xl bg-white p-5"><TrendChart label="Project requests and enquiries per day (30 days)" points={d.requestTrend.map((p) => ({ bucket: p.bucket, value: Number(p.requests) + Number(p.enquiries) }))} /></div>
          <div className="rounded-2xl bg-white p-5"><BarList title="Most requested domains (90 days)" rows={d.popularDomains.map((r) => ({ label: domainName(r.domain), value: Number(r.count) }))} empty="No requests with a domain yet." /></div>
          <div className="rounded-2xl bg-white p-5">
            <h3 className="text-base font-semibold">From lead to finished project</h3>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-paper-2 p-3"><dd className="text-2xl font-semibold">{fmt(d.conversion.leads)}</dd><dt className="text-xs text-muted">Students who left details</dt></div>
              <div className="rounded-xl bg-paper-2 p-3"><dd className="text-2xl font-semibold">{fmt(d.conversion.contacted)}</dd><dt className="text-xs text-muted">Contacted ({pct(d.conversion.contacted, d.conversion.leads)})</dt></div>
              <div className="rounded-xl bg-paper-2 p-3"><dd className="text-2xl font-semibold">{fmt(d.conversion.completed)}</dd><dt className="text-xs text-muted">Completed ({pct(d.conversion.completed, d.conversion.leads)})</dt></div>
            </dl>
            <p className="mt-3 text-sm text-muted">Custom project requests: {fmt(d.conversion.requests)} received, {fmt(d.conversion.requestsCompleted)} completed ({pct(d.conversion.requestsCompleted, d.conversion.requests)}).</p>
          </div>
        </div>

        <div className="mt-8 flex items-end justify-between"><h2 className="text-lg font-semibold">Latest project requests</h2><Link href="/admin/requests" className="text-sm underline">See all requests</Link></div>
        {d.recentRequests.length === 0 ? <div className="mt-3"><Empty title="No project requests yet">When a student sends the project request form, it appears here and in Notifications.</Empty></div> : (
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl bg-white">
            {d.recentRequests.map((r) => (
              <li key={r.id}><Link href={`/admin/requests?ref=${encodeURIComponent(r.referenceId)}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-paper-2">
                <span className="min-w-0"><span className="block font-medium">{r.projectName || "Untitled request"}</span><span className="block text-sm text-muted">{r.name} · {domainName(r.domain)} · {when(r.createdAt)} · <span className="font-mono">{r.referenceId}</span></span></span>
                <StatusPill status={r.status} />
              </Link></li>
            ))}
          </ul>
        )}

        <h2 className="mt-8 text-lg font-semibold">Quick actions</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { href: "/admin/requests", label: "Review project requests", Icon: ClipboardList },
            { href: "/admin/projects", label: "Add or edit a website project", Icon: FolderKanban },
            { href: "/admin/site-content", label: "Change homepage, contact or announcements", Icon: PenSquare },
            { href: "/admin/media", label: "Upload pictures", Icon: ImageIcon },
          ].map(({ href, label, Icon }) => <Link key={href} href={href} className="flex min-h-16 items-center gap-3 rounded-2xl bg-white px-5 font-medium hover:shadow-md"><Icon size={20} aria-hidden />{label}</Link>)}
        </div>
        <Help>Visitor numbers only count people who accepted analytics cookies, so real traffic can be higher. Requests, leads and enquiries are exact counts from the database.</Help>
      </>)}
    </section>
  );
}

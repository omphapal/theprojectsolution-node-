"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, Check, Cpu, FileText, GraduationCap, Hammer, Lock, MessageCircleQuestion, Package, Wrench } from "lucide-react";
import { api } from "@/lib/api/client";
import { techsFor } from "@/lib/tech";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import UnlockForm, { type ProjectRef } from "@/components/access/UnlockForm";
import { useCatalogueAccess } from "@/components/access/CatalogueAccess";

/**
 * The mandatory form on a project page.
 *
 * Full details are never part of the page HTML. They are fetched from GET /backend/catalogue/projects/{slug}/details,
 * which the API only answers once this browser's HttpOnly lead session exists, i.e. after a stored submission.
 * Typing the URL directly therefore shows the public teaser (title + one-line summary) and this form, never the details.
 * Submitting here records interest in this project and unlocks the whole catalogue.
 */
/** Admin-entered links are shown only when they are plain https:// addresses (GitHub links only to github.com). */
const safeLink = (v: unknown, github = false) => (typeof v === "string" && (github ? /^https:\/\/(www\.)?github\.com\/[^\s"<>]+$/i : /^https:\/\/[^\s"<>]+$/i).test(v) ? v : undefined);

type Details = {
  slug: string; title: string; kind: "detailed" | "topic"; technologies?: string[]; features?: string[]; deliverables?: string[];
  sourceUrl?: string; notice?: string; contentStatus?: string; domain?: string;
  sources?: { file: string; page?: number | null; section?: string; number?: number | null; originalTitle: string }[];
  [k: string]: unknown;
};
type State = { kind: "loading" } | { kind: "locked" } | { kind: "open"; details: Details } | { kind: "offline" };

export default function ProjectGate({ slug, title, domain, visual }: ProjectRef) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const access = useCatalogueAccess();
  const dialog = useRef<HTMLDialogElement>(null);
  const autoOpened = useRef(false);
  /** Set once the server has stored the enquiry, so the confirmation stays on screen while details load. */
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get<Details>(`/catalogue/projects/${encodeURIComponent(slug)}/details`, { timeoutMs: 10000 });
    if (res.ok) { setState({ kind: "open", details: res.data }); return true; }
    setState({ kind: res.status === 403 ? "locked" : "offline" });
    return false;
  }, [slug]);

  useEffect(() => { void load(); }, [load]);
  // Unlocked elsewhere on this page (or "Not you?"): follow the server's answer.
  useEffect(() => { if ((access.status === "unlocked" && state.kind === "locked") || (access.status === "locked" && state.kind === "open")) void load(); }, [access.status, state.kind, load]);
  useEffect(() => {
    if (state.kind === "locked" && !autoOpened.current && dialog.current && !dialog.current.open) {
      autoOpened.current = true;
      dialog.current.showModal();
    }
  }, [state.kind]);

  const open = () => dialog.current?.showModal();
  const close = () => dialog.current?.close();

  return (
    <>
      {state.kind === "loading" && <div className="sheet h-48 animate-pulse" aria-busy="true" aria-label="Loading project details" />}
      {state.kind === "offline" && (
        <div className="rounded-2xl border border-line bg-card p-6" role="status">
          <p className="font-semibold">Full project details are temporarily unavailable.</p>
          <p className="mt-2 text-ink-2">Our server could not be reached. Ask on WhatsApp and we&rsquo;ll send the details directly.</p>
          <div className="mt-4 flex flex-wrap gap-3"><WhatsAppCTA ctx={{ kind: "project", title }} label="Ask on WhatsApp" /><button type="button" className="btn btn-ghost" onClick={() => void load()}>Try again</button></div>
        </div>
      )}
      {state.kind === "locked" && <LockedPanel title={title} onOpen={open} />}
      {state.kind === "open" && <FullDetails d={state.details} />}

      <dialog ref={dialog} aria-labelledby="gate-title" className="gate-dialog m-auto w-[min(100%-1.5rem,40rem)] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-[24px] border border-line bg-card p-0 text-ink shadow-[0_40px_90px_-30px_rgba(20,16,23,.55)] backdrop:bg-night/60 backdrop:backdrop-blur-sm">
        {(state.kind === "locked" || saved) && (
          <UnlockForm target={{ type: "project", project: { slug, title, domain, visual } }} prefill={access.prefill} onClose={close}
            onForget={access.forget}
            onSaved={async () => { setSaved(true); const ok = await load(); void access.refresh(); return ok; }}
            onDone={() => { close(); document.getElementById("details")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
        )}
      </dialog>
    </>
  );
}

function LockedPanel({ title, onOpen }: { title: string; onOpen: () => void }) {
  return (
    <div className="stage on-dark grain relative overflow-hidden rounded-[24px] p-6 text-white sm:p-8">
      <div className="relative z-10 grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
        <div className="min-w-0">
          <p className="t-kicker text-white/60">Full project details</p>
          <h2 className="t-h3 mt-3 [overflow-wrap:anywhere]">Unlock everything for <span className="em">{title}</span></h2>
          <ul className="mt-4 grid gap-1.5 text-white/80 sm:grid-cols-2">
            {["Features and modules", "What you get (code, report, PPT)", "Technology stack explained", "Every other project in every domain"].map((x) => (
              <li key={x} className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-ember-light" aria-hidden />{x}</li>
            ))}
          </ul>
        </div>
        <button type="button" className="btn btn-primary btn-lg" onClick={onOpen}><Lock size={17} aria-hidden /> Unlock details</button>
      </div>
    </div>
  );
}

function Block({ id, icon, title, note, children }: { id: string; icon: React.ReactNode; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-28 border-t border-line pt-10">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-plum-soft text-plum" aria-hidden>{icon}</span>
        <h2 id={`${id}-h`} className="t-h3 !text-[1.6rem]">{title}</h2>
      </div>
      {note && <p className="t-meta mt-3 text-muted">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
const Ticks = ({ items }: { items: string[] }) => (
  <ul className="grid gap-2.5 sm:grid-cols-2">{items.map((i) => <li key={i} className="flex min-w-0 gap-3 rounded-xl border border-line bg-card px-4 py-3 [overflow-wrap:anywhere]"><Check size={18} className="mt-0.5 shrink-0 text-plum" aria-hidden />{i}</li>)}</ul>
);
const list = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).map(String) : []);

function FullDetails({ d }: { d: Details }) {
  const techs = techsFor(d.technologies ?? []);
  const learn = [...new Set(techs.flatMap((x) => x.learn))].slice(0, 10);
  const before = [...new Set(techs.flatMap((x) => x.before))];
  const setup = [...new Set(techs.flatMap((x) => x.setup))];
  const kit = [...new Set(techs.flatMap((x) => x.kit ?? []))];
  const hardware = techs.some((x) => x.hardware) || ["iot", "embedded", "robotics"].includes(d.domain ?? "");
  const features = list(d.features), deliverables = list(d.deliverables);
  const extra = (["objectives", "modules"] as const).map((k) => [k, list(d[k])] as const).filter(([, v]) => v.length);
  const viva = [...new Set([
    `Explain ${d.title} in two minutes: the problem, your solution and who benefits.`,
    ...features.slice(0, 3).map((f) => `How does “${f.replace(/\.$/, "")}” work, from input to output?`),
    ...techs.slice(0, 4).map((x) => x.viva[0]),
    ...(d.kind === "topic" ? ["Why did you choose this topic, and what makes your version different?", "Which sensors, libraries or datasets did you use, and why?"] : []),
  ])];

  return (
    <div className="space-y-12">
      <p className="flex items-center gap-2 rounded-xl border border-moss/30 bg-moss/5 px-4 py-3 text-sm text-ink-2" role="status"><Check size={16} className="shrink-0 text-moss" aria-hidden />Full details unlocked. Every project in the catalogue is open on this device.</p>

      {d.kind === "topic" ? (
        <Block id="build" icon={<Hammer size={19} />} title="About this project idea">
          <p className="max-w-3xl leading-relaxed text-ink-2">{d.notice ?? "Detailed information is available on enquiry."}</p>
          <p className="mt-4 max-w-3xl text-ink-2">We&rsquo;ll prepare the scope with you: objectives, modules, hardware or software stack, and a deliverables package matched to your college&rsquo;s guidelines.</p>
          <div className="mt-6 flex flex-wrap gap-3"><WhatsAppCTA ctx={{ kind: "customise", title: d.title }} label="Discuss this idea on WhatsApp" /><Link href={`/custom-project?base=${encodeURIComponent(d.slug)}`} className="btn btn-ghost">Customize this project</Link></div>
        </Block>
      ) : (
        <Block id="build" icon={<Hammer size={19} />} title="What you'll build">
          {features.length > 0 && <><h3 className="mb-3 text-lg font-semibold tracking-tight">Key features</h3><Ticks items={features} /></>}
          {extra.map(([k, v]) => <div key={k}><h3 className="mb-3 mt-6 text-lg font-semibold capitalize tracking-tight">{k}</h3><Ticks items={v} /></div>)}
          {(safeLink(d.demoUrl) || safeLink(d.githubUrl, true)) && (
            <div className="mt-6 flex flex-wrap gap-3">
              {safeLink(d.demoUrl) && <a href={safeLink(d.demoUrl)} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-ghost">Live demo</a>}
              {safeLink(d.githubUrl, true) && <a href={safeLink(d.githubUrl, true)} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-ghost">Source on GitHub</a>}
            </div>
          )}
        </Block>
      )}

      {deliverables.length > 0 && (
        <Block id="get" icon={<Package size={19} />} title="What you get" note="As listed for this project. Confirm the exact package when you enquire."><Ticks items={deliverables} /></Block>
      )}

      {(d.technologies ?? []).length > 0 && (
        <Block id="stack" icon={<Cpu size={19} />} title="Technology stack" note={d.kind === "topic" ? "Named in the project title. The full stack is confirmed with you." : undefined}>
          <ul className="grid gap-3 sm:grid-cols-2">
            {(d.technologies ?? []).map((raw) => {
              const k = techs.find((x) => x.match.test(raw) && x.slug !== "python" && x.slug !== "javascript") ?? techs.find((x) => x.match.test(raw));
              return (
                <li key={raw} className="min-w-0 rounded-xl border border-line bg-card p-4">
                  <p className="font-semibold [overflow-wrap:anywhere]">{raw}</p>
                  {k ? <p className="mt-1 text-sm text-ink-2">{k.summary} <Link href={`/technologies/${k.slug}`} className="link text-sm">Learn {k.name}</Link></p> : <p className="mt-1 text-sm text-muted">Listed in this project&rsquo;s stack.</p>}
                </li>
              );
            })}
          </ul>
        </Block>
      )}

      {learn.length > 0 && (
        <Block id="learn" icon={<GraduationCap size={19} />} title="What you'll learn" note="General guidance based on the technologies this project lists.">
          <ul className="grid gap-2 sm:grid-cols-2">{learn.map((x) => <li key={x} className="flex gap-2.5"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-plum" aria-hidden />{x}</li>)}</ul>
        </Block>
      )}

      {(setup.length > 0 || hardware) && (
        <Block id="need" icon={<Wrench size={19} />} title="What you need" note="Typical setup for this stack. Exact versions are confirmed with the project.">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-line bg-card p-5"><p className="t-meta text-muted">Software</p>
              <ul className="mt-3 space-y-2">{(setup.length ? setup : ["Confirmed with you on enquiry"]).map((x) => <li key={x} className="flex gap-2.5"><Check size={16} className="mt-1 shrink-0 text-moss" aria-hidden />{x}</li>)}</ul></div>
            <div className="rounded-2xl border border-line bg-card p-5"><p className="t-meta text-muted">Hardware</p>
              {hardware ? <ul className="mt-3 space-y-2">{(kit.length ? kit : ["Board, sensors and modules are confirmed with you on enquiry"]).map((x) => <li key={x} className="flex gap-2.5"><Check size={16} className="mt-1 shrink-0 text-moss" aria-hidden />{x}</li>)}</ul>
                : <p className="mt-3 text-ink-2">No special hardware — a laptop or desktop is enough.</p>}</div>
          </div>
        </Block>
      )}

      {before.length > 0 && (
        <Block id="before" icon={<BookOpen size={19} />} title="Before you start" note="Prerequisites and official documentation for this stack.">
          <ul className="flex flex-wrap gap-2">{before.map((x) => <li key={x} className="rounded-lg bg-ember-soft px-3 py-1.5 text-[0.92rem]">{x}</li>)}</ul>
          <ul className="mt-5 space-y-1.5">{techs.map((x) => <li key={x.slug}><a href={x.docs.url} target="_blank" rel="noopener noreferrer" className="link">{x.docs.label} ↗</a></li>)}</ul>
        </Block>
      )}

      <Block id="viva" icon={<MessageCircleQuestion size={19} />} title="Prepare for your viva" note="Questions examiners commonly ask about projects like this.">
        <ol className="space-y-2.5">{viva.map((q, i) => <li key={q} className="flex gap-3 rounded-xl border border-line bg-card px-4 py-3"><span className="font-mono text-sm text-plum">{String(i + 1).padStart(2, "0")}</span><span className="min-w-0 [overflow-wrap:anywhere]">{q}</span></li>)}</ol>
        <Link href="/learn/viva-preparation" className="link mt-5 inline-block">Read the full viva preparation guide →</Link>
      </Block>

      {!!d.sources?.length && (
        <section className="border-t border-line pt-6 text-sm text-muted">
          <p className="flex items-center gap-2 font-medium text-ink-2"><FileText size={15} aria-hidden />Source</p>
          <ul className="mt-2 space-y-1">
            {d.sources.map((s, i) => <li key={i} className="[overflow-wrap:anywhere]">{d.sourceUrl && s.file.includes("theprojectsolution") ? <a href={d.sourceUrl} className="underline" rel="noopener">Original project page</a> : <>{s.file}{s.page ? `, page ${s.page}` : ""}{s.section ? ` — ${s.section}` : ""}{s.number ? ` #${s.number}` : ""}: “{s.originalTitle}”</>}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

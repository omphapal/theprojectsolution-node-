import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Lightbulb } from "lucide-react";
import ProjectActions from "@/components/projects/ProjectActions";
import ProjectVisual from "@/components/projects/ProjectVisual";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { domainLabel, profileOf, trackOf, type MediaRef, type Visual } from "@/lib/catalogue";

export type CardProject = {
  slug: string;
  title: string;
  abstract?: string;
  category?: string;
  branch?: string;
  technologies?: string[];
  domain?: string;
  kind?: "detailed" | "topic";
  visual?: Visual;
  card?: MediaRef;
  thumbnailUrl?: string;
};

type Variant = "default" | "feature" | "compact" | "split";

/** Card media: an admin-uploaded thumbnail or photo when one exists, otherwise the project's original illustration. */
function Media({ p, sizes, className = "", dark }: { p: CardProject; sizes: string; className?: string; dark?: boolean }) {
  const cls = `object-cover transition-transform duration-700 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.05] ${className}`;
  const src = p.thumbnailUrl ?? (p.card && p.card.kind !== "ILLUSTRATION" ? p.card.path : undefined);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- API media hosts are not known at build time
    if (/^(https?:\/\/|\/backend\/)/.test(src)) return <img src={src} alt={p.card?.alt ?? p.title} loading="lazy" decoding="async" className={`absolute inset-0 h-full w-full ${cls}`} />;
    return <Image src={src} alt={p.card?.alt ?? p.title} fill sizes={sizes} className={cls} />;
  }
  return (
    <div className={`absolute inset-0 transition-transform duration-700 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.04] ${className}`}>
      <ProjectVisual slug={p.slug} domain={p.domain ?? trackOf(p.category).key} visual={p.visual ?? { motif: "code", variant: "editor" }} tone={dark ? "dark" : "light"} />
    </div>
  );
}

const Kind = ({ p, dark }: { p: CardProject; dark?: boolean }) => p.kind === "topic"
  ? <span className={`t-meta inline-flex items-center gap-1 ${dark ? "text-white/75" : "text-muted"}`}><Lightbulb size={13} aria-hidden />Project idea</span>
  : null;

/**
 * Photo-led project card. Three compositions:
 * - default: photo header + glass chips + body (grids)
 * - feature: full-bleed photo with a glass information panel (bento heroes)
 * - compact: horizontal row (lists, menus)
 * Every card has View details, save/compare and a direct WhatsApp enquiry naming the project.
 */
export default function ProjectCard({ p, headingLevel = 3, reason, variant = "default", priority }: { p: CardProject; headingLevel?: 2 | 3; reason?: React.ReactNode; variant?: Variant; priority?: boolean }) {
  const t = trackOf(p.domain ?? p.category);
  const hw = profileOf({ technologies: p.technologies ?? [], domain: p.domain }).hardware;
  const label = p.domain ? domainLabel({ domain: p.domain, category: p.category, kind: p.kind }) : p.category ?? t.short;
  const H = `h${headingLevel}` as "h3";
  const link = <Link href={`/projects/${p.slug}`} className="after:absolute after:inset-0 after:z-[1] after:content-[''] focus-visible:outline-none">{p.title}</Link>;

  if (variant === "feature") {
    return (
      <article className="ring-grad group relative isolate flex h-full min-h-[26rem] flex-col justify-end overflow-hidden rounded-[24px] bg-night text-white focus-within:outline focus-within:outline-2 focus-within:outline-violet" data-spotlight>
        <Media p={p} sizes="(min-width:1024px) 50vw, 100vw" className="opacity-90" dark />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(20,16,23,0)_30%,rgba(20,16,23,.5)_62%,rgba(20,16,23,.9))]" />
        <div className="absolute left-4 right-4 top-4 z-10 flex items-start justify-between">
          <span className="tag-glass t-meta inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-medium"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{label}</span>
          <ProjectActions slug={p.slug} title={p.title} compact tone="glass" />
        </div>
        <div className="glass relative z-[2] m-3 p-5 sm:m-4 sm:p-6">
          <p className="t-meta flex flex-wrap items-center gap-x-2 text-white/75"><span>{[p.branch, hw ? "Hardware + software" : "Software"].filter(Boolean).join(" · ")}</span><Kind p={p} dark /></p>
          <H className="mt-2 text-2xl font-medium leading-[1.1] tracking-[-0.03em] [overflow-wrap:anywhere] sm:text-[2rem]">{link}</H>
          {p.abstract && <p className="mt-2 line-clamp-2 text-[0.95rem] text-white/70">{p.abstract}</p>}
          <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-3">
            <ul className="flex flex-wrap gap-1.5" aria-label="Technologies">{(p.technologies ?? []).slice(0, 3).map((x) => <li key={x} className="tag tag-glass">{x}</li>)}</ul>
            <div className="flex items-center gap-2">
              <WhatsAppCTA ctx={{ kind: "project", title: p.title }} variant="icon" />
              <span className="inline-flex items-center gap-1 text-sm font-semibold">Details <ArrowUpRight size={16} aria-hidden /></span>
            </div>
          </div>
        </div>
      </article>
    );
  }

  if (variant === "split") {
    return (
      <article className="sheet lift group relative grid h-full overflow-hidden sm:grid-cols-[0.9fr_1.1fr] spot-light" data-spotlight>
        <div className="relative min-h-44 overflow-hidden">
          <Media p={p} sizes="(min-width:1024px) 20vw, 50vw" />
          <span className="tag-glass t-meta absolute left-3 top-3 inline-flex items-center gap-2 rounded-full px-2.5 py-1 font-medium"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{label}</span>
        </div>
        <div className="flex flex-col p-5">
          <p className="t-meta flex flex-wrap items-center gap-x-2 text-muted"><span>{[p.branch, hw ? "Hardware + software" : "Software"].filter(Boolean).join(" · ")}</span><Kind p={p} /></p>
          <H className="t-h3 mt-2 !text-[1.15rem] group-hover:text-violet-ink">{link}</H>
          {p.abstract && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-2">{p.abstract}</p>}
          <div className="relative z-10 mt-auto flex items-center justify-between gap-3 pt-4">
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-violet-ink">View details <ArrowUpRight size={16} aria-hidden /></span>
            <WhatsAppCTA ctx={{ kind: "project", title: p.title }} variant="icon" />
          </div>
        </div>
      </article>
    );
  }

  if (variant === "compact") {
    return (
      <article className="group relative flex h-full items-center gap-4 rounded-2xl border border-line bg-card p-2.5 pr-3 transition-colors hover:border-ink">
        <div className="relative aspect-square w-20 shrink-0 overflow-hidden rounded-xl"><Media p={p} sizes="80px" /></div>
        <div className="min-w-0 flex-1">
          <p className="t-meta" style={{ color: t.text }}>{label}</p>
          <H className="mt-0.5 font-semibold leading-snug [overflow-wrap:anywhere] group-hover:text-violet-ink">{link}</H>
          <p className="t-meta mt-1 truncate text-muted">{(p.technologies ?? []).slice(0, 3).join(" · ")}</p>
        </div>
        <WhatsAppCTA ctx={{ kind: "project", title: p.title }} variant="icon" />
      </article>
    );
  }

  return (
    <article className="sheet lift group relative flex h-full flex-col overflow-hidden spot-light" data-spotlight>
      <div className="relative aspect-[16/10] overflow-hidden">
        <Media p={p} sizes="(min-width:1280px) 30vw, (min-width:640px) 50vw, 100vw" />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(20,16,23,.18),transparent_38%)]" />
        <div className="absolute left-3 right-3 top-3 flex items-start justify-between">
          <span className="tag-glass t-meta inline-flex items-center gap-2 rounded-full px-2.5 py-1 font-medium"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{label}</span>
          <ProjectActions slug={p.slug} title={p.title} compact tone="glass" />
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="t-meta flex flex-wrap items-center gap-x-2 text-muted"><span>{[p.branch, hw ? "Hardware + software" : "Software"].filter(Boolean).join(" · ")}</span><Kind p={p} /></p>
        <H className="t-h3 mt-2 !text-[1.2rem] [overflow-wrap:anywhere] group-hover:text-violet-ink">{link}</H>
        {p.abstract ? <p className="mt-2 line-clamp-2 text-[0.95rem] leading-relaxed text-ink-2">{p.abstract}</p>
          : p.kind === "topic" && <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-2">Detailed scope and deliverables are shared on enquiry.</p>}
        {reason && <div className="relative z-10 mt-3">{reason}</div>}
        {!!p.technologies?.length && (
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Technologies">
            {p.technologies.slice(0, 4).map((x) => <li key={x} className="tag">{x}</li>)}
            {p.technologies.length > 4 && <li className="tag">+{p.technologies.length - 4}</li>}
          </ul>
        )}
        <div className="relative z-10 mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-violet-ink">View details <ArrowUpRight size={16} aria-hidden className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span>
          <WhatsAppCTA ctx={{ kind: "project", title: p.title }} variant="icon" />
        </div>
      </div>
    </article>
  );
}

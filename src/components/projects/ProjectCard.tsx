import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import ProjectActions from "@/components/projects/ProjectActions";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { projectPhoto, trackOf } from "@/lib/catalogue";
import { isHardware } from "@/lib/tech";

export type CardProject = {
  slug: string;
  title: string;
  abstract?: string;
  category?: string;
  branch?: string;
  technologies?: string[];
  thumbnailUrl?: string;
};

type Variant = "default" | "feature" | "compact" | "split";

function Media({ p, sizes, className = "" }: { p: CardProject; sizes: string; className?: string }) {
  const photo = projectPhoto(p.slug, p.category);
  const src = p.thumbnailUrl ?? photo.src;
  const cls = `object-cover transition-transform duration-700 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.07] ${className}`;
  // eslint-disable-next-line @next/next/no-img-element -- API media hosts are not known at build time
  if (/^https?:\/\//.test(src)) return <img src={src} alt={p.title} loading="lazy" decoding="async" className={`absolute inset-0 h-full w-full ${cls}`} />;
  return (
    <Image src={src} alt={p.thumbnailUrl ? `${p.title}` : `Representative photo: ${photo.alt}`} fill sizes={sizes}
      className={`object-cover transition-transform duration-700 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.07] ${className}`} />
  );
}

/**
 * Photo-led project card. Three compositions:
 * - default: photo header + glass chips + body (grids)
 * - feature: full-bleed photo with a glass information panel (bento heroes)
 * - compact: horizontal row (lists, menus)
 * Every card has View details, save/compare and a direct WhatsApp enquiry naming the project.
 */
export default function ProjectCard({ p, headingLevel = 3, reason, variant = "default", priority }: { p: CardProject; headingLevel?: 2 | 3; reason?: React.ReactNode; variant?: Variant; priority?: boolean }) {
  const t = trackOf(p.category);
  const hw = isHardware(p.technologies);
  const H = `h${headingLevel}` as "h3";
  const link = <Link href={`/projects/${p.slug}`} className="after:absolute after:inset-0 after:z-[1] after:content-[''] focus-visible:outline-none">{p.title}</Link>;

  if (variant === "feature") {
    return (
      <article className="ring-grad group relative isolate flex h-full min-h-[26rem] flex-col justify-end overflow-hidden rounded-[28px] bg-night text-white focus-within:outline focus-within:outline-2 focus-within:outline-violet" data-spotlight>
        <Media p={p} sizes="(min-width:1024px) 50vw, 100vw" className="opacity-90" />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,8,32,0)_25%,rgba(11,8,32,.55)_60%,rgba(11,8,32,.92))]" />
        <div aria-hidden className="absolute inset-0 opacity-50 mix-blend-color" style={{ background: t.grad }} />
        <div className="absolute left-4 right-4 top-4 z-10 flex items-start justify-between">
          <span className="tag-glass t-meta inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-medium"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{p.category ?? t.label}</span>
          <ProjectActions slug={p.slug} title={p.title} compact tone="glass" />
        </div>
        <div className="glass relative z-[2] m-3 p-5 sm:m-4 sm:p-6">
          <p className="t-meta text-white/75">{[p.branch, hw ? "Hardware + software" : "Software"].filter(Boolean).join(" · ")}</p>
          <H className="mt-2 font-display text-2xl font-bold leading-tight sm:text-[1.9rem]">{link}</H>
          {p.abstract && <p className="mt-2 line-clamp-2 text-[0.95rem] text-white/80">{p.abstract}</p>}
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
          <div aria-hidden className="absolute inset-0 opacity-40 mix-blend-multiply" style={{ background: t.grad }} />
          <span className="tag-glass t-meta absolute left-3 top-3 inline-flex items-center gap-2 rounded-full px-2.5 py-1 font-medium"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{p.category ?? t.label}</span>
        </div>
        <div className="flex flex-col p-5">
          <p className="t-meta text-muted">{[p.branch, hw ? "Hardware + software" : "Software"].filter(Boolean).join(" · ")}</p>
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
      <article className="group relative flex h-full items-center gap-4 rounded-2xl border border-line bg-white/80 p-2.5 pr-3 backdrop-blur transition-colors hover:border-violet">
        <div className="relative aspect-square w-20 shrink-0 overflow-hidden rounded-xl"><Media p={p} sizes="80px" /></div>
        <div className="min-w-0 flex-1">
          <p className="t-meta" style={{ color: t.text }}>{p.category}</p>
          <H className="mt-0.5 font-display font-semibold leading-snug group-hover:text-violet-ink">{link}</H>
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
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,8,32,.15),transparent_35%,rgba(11,8,32,.55))]" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1.5" style={{ background: t.grad }} />
        <div className="absolute left-3 right-3 top-3 flex items-start justify-between">
          <span className="tag-glass t-meta inline-flex items-center gap-2 rounded-full px-2.5 py-1 font-medium"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{p.category ?? t.label}</span>
          <ProjectActions slug={p.slug} title={p.title} compact tone="glass" />
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="t-meta text-muted">{[p.branch, hw ? "Hardware + software" : "Software"].filter(Boolean).join(" · ")}</p>
        <H className="t-h3 mt-2 !text-[1.2rem] group-hover:text-violet-ink">{link}</H>
        {p.abstract && <p className="mt-2 line-clamp-2 text-[0.95rem] leading-relaxed text-ink-2">{p.abstract}</p>}
        {reason && <div className="relative z-10 mt-3">{reason}</div>}
        {!!p.technologies?.length && (
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Technologies">
            {p.technologies.slice(0, 4).map((x, i) => <li key={x} className="tag" style={i === 0 ? { background: t.soft, borderColor: "transparent", color: t.text } : undefined}>{x}</li>)}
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

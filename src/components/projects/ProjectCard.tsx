import Link from "next/link";
import ProjectArt from "@/components/ui/ProjectArt";
import ProjectActions from "@/components/projects/ProjectActions";
import { trackOf } from "@/lib/catalogue";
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

/** Spec-sheet project card. Real fields only; the illustration is labelled as such. */
export default function ProjectCard({ p, headingLevel = 3, reason }: { p: CardProject; headingLevel?: 2 | 3; reason?: React.ReactNode }) {
  const t = trackOf(p.category);
  const hw = isHardware(p.technologies);
  const H = `h${headingLevel}` as "h3";
  return (
    <article className="sheet lift group relative flex h-full flex-col overflow-hidden">
      <div className="relative">
        {p.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.thumbnailUrl} alt="" loading="lazy" decoding="async" className="aspect-[16/9] w-full object-cover" />
        ) : (
          <ProjectArt slug={p.slug} category={p.category} className="aspect-[16/9]" label={`Illustration for ${p.title}`} />
        )}
        <span className="t-meta absolute left-3 top-3 rounded-md px-2 py-1 font-medium" style={{ background: "#fffcf7", color: t.text }}>
          {p.category ?? t.label}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="t-meta text-muted">{[p.branch, hw ? "Hardware + software" : "Software"].filter(Boolean).join(" · ")}</p>
        <H className="t-h3 mt-2 text-[1.2rem]">
          <Link href={`/projects/${p.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {p.title}
          </Link>
        </H>
        {p.abstract && <p className="mt-2 line-clamp-2 text-[0.95rem] leading-relaxed text-ink-2">{p.abstract}</p>}
        {reason && <div className="mt-3">{reason}</div>}
        {!!p.technologies?.length && (
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Technologies">
            {p.technologies.slice(0, 4).map((x) => <li key={x} className="tag">{x}</li>)}
            {p.technologies.length > 4 && <li className="tag">+{p.technologies.length - 4}</li>}
          </ul>
        )}
        <div className="relative z-10 mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="text-sm font-semibold text-plum group-hover:underline group-hover:underline-offset-4">View project →</span>
          <ProjectActions slug={p.slug} title={p.title} compact />
        </div>
      </div>
    </article>
  );
}

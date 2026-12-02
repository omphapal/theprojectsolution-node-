import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import Photo, { projectPhotoSlot } from "@/components/ui/Photo";
import ProjectCard from "@/components/projects/ProjectCard";
import ShortlistButton from "@/components/projects/ShortlistButton";
import type { Project } from "@/lib/api/types";

/** One editorial lead project with supporting API-published project cards. */
export default function FeaturedProjectShowcase({ projects }: { projects: Project[] }) {
  const [lead, ...supporting] = projects;
  if (!lead) return null;
  return (
    <div className="mt-12">
      <article className="project-spotlight grid overflow-hidden rounded-[2rem] bg-ink text-white lg:grid-cols-[1.12fr_0.88fr]">
        <Link href={`/projects/${lead.slug}`} className="group relative block min-h-[18rem] overflow-hidden sm:min-h-[26rem]" aria-label={`View ${lead.title}`}>
          <Photo src={lead.thumbnailUrl} slot={!lead.thumbnailUrl ? projectPhotoSlot(lead.category) : undefined}
            alt={lead.thumbnailUrl ? `${lead.title} project` : `Illustrative ${lead.category || "engineering"} image for ${lead.title}`}
            subject={lead.thumbnailUrl ? undefined : `Illustrative · ${lead.category || "Engineering"}`}
            ratio="" className="project-spotlight-photo" sizes="(min-width:1024px) 58vw, 100vw" />
          <span className="absolute right-5 top-5 grid h-12 w-12 place-items-center rounded-full bg-white text-ink transition-transform group-hover:rotate-45" aria-hidden><ArrowUpRight size={22} /></span>
        </Link>
        <div className="flex flex-col justify-between gap-10 p-7 sm:p-10 lg:p-12">
          <div>
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-brand-lilac">Selected project · 01</p>
            <p className="mt-5 text-sm text-white/60">{[lead.category, lead.projectType].filter(Boolean).join(" · ") || "Engineering project"}</p>
            <h3 className="mt-3 max-w-xl text-3xl leading-[1.05] tracking-tight sm:text-4xl lg:text-5xl">
              <Link href={`/projects/${lead.slug}`} className="hover:text-brand-lilac">{lead.title}</Link>
            </h3>
            {lead.abstract && <p className="mt-5 max-w-lg leading-relaxed text-white/70 line-clamp-3">{lead.abstract}</p>}
            {!!lead.technologies?.length && <ul className="mt-6 flex flex-wrap gap-2">{lead.technologies.slice(0, 5).map((technology) => <li key={technology} className="rounded-full border border-white/20 px-3 py-1.5 text-xs text-white/75">{technology}</li>)}</ul>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-5">
            <Link href={`/projects/${lead.slug}`} className="text-sm font-medium text-white underline-offset-4 hover:underline">Explore project <span aria-hidden>↗</span></Link>
            <ShortlistButton slug={lead.slug} />
          </div>
        </div>
      </article>
      {supporting.length > 0 && <div className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2">{supporting.slice(0, 2).map((project) => <ProjectCard key={project.slug} p={project} />)}</div>}
    </div>
  );
}

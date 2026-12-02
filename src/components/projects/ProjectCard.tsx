import Link from "next/link";
import Photo, { projectPhotoSlot } from "@/components/ui/Photo";
import type { Project } from "@/lib/api/types";
import ShortlistButton from "@/components/projects/ShortlistButton";

export default function ProjectCard({ p, tall }: { p: Project; tall?: boolean }) {
  const imageSlot = projectPhotoSlot(p.category);
  return (
    <article className="group flex flex-col">
      <Link href={`/projects/${p.slug}`} className="block overflow-hidden rounded-2xl" aria-label={`View ${p.title}`}>
        <div className="transition-transform duration-700 ease-out group-hover:scale-[1.03]">
          <Photo src={p.thumbnailUrl} slot={!p.thumbnailUrl ? imageSlot : undefined} alt={p.thumbnailUrl ? `${p.title} project` : `Illustrative ${p.category || "engineering"} image for ${p.title}`} subject={p.thumbnailUrl ? p.category : `Illustrative · ${p.category || "Engineering"}`} ratio={tall ? "aspect-[4/5]" : "aspect-[4/3]"} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" />
        </div>
      </Link>
      <div className="mt-4 flex items-center gap-2 text-xs">
        {p.category && <span className="eyebrow !text-cobalt">{p.category}</span>}
        {p.projectType && <span className="eyebrow">· {p.projectType}</span>}
      </div>
      <h3 className="mt-2 text-xl leading-snug">
        <Link href={`/projects/${p.slug}`} className="hover:underline underline-offset-4">{p.title}</Link>
      </h3>
      {p.abstract && <p className="mt-2 line-clamp-2 text-[0.95rem] text-slate-soft">{p.abstract}</p>}
      {!!p.technologies?.length && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {p.technologies.slice(0, 4).map((t) => (
            <li key={t} className="rounded-full border hairline px-2.5 py-0.5 text-xs text-slate-soft">{t}</li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex gap-5 text-sm font-medium">
        <Link href={`/projects/${p.slug}`} className="underline-offset-4 hover:underline">View Details</Link>
        <Link href={`/contact?project=${encodeURIComponent(p.slug)}`} className="text-cobalt underline-offset-4 hover:underline">Enquire about this project</Link>
      </div>
      <div className="mt-3"><ShortlistButton slug={p.slug} /></div>
    </article>
  );
}

import Image from "next/image";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { PHOTOS } from "@/data/photos";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Image Credits", description: "Sources, authors and licences of the photographs used on this website.", path: "/credits" });

export default function CreditsPage() {
  return (
    <>
      <Breadcrumbs items={[{ name: "Image credits", path: "/credits" }]} />
      <PageHero eyebrow="Image credits" title="Photography on this site" lead="All photos come from Wikimedia Commons under the licences listed. They are representative images of technologies and student work — not pictures of a specific catalogue project. Changes made: every image was resized, converted to WebP and colour-graded (reduced saturation, warm highlights, violet-tinted shadows) to match the site palette. Adapted versions of CC BY-SA images are shared under the same licence." />
      <ul className="container-x grid gap-4 pb-10 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(PHOTOS).map(([key, p]) => (
          <li key={key} className="sheet overflow-hidden">
            <div className="relative aspect-[16/10]"><Image src={p.src} alt={p.alt} fill sizes="(min-width:1024px) 30vw, 50vw" className="object-cover" /></div>
            <div className="p-4 text-sm">
              <p className="font-semibold">{p.title}</p>
              <p className="mt-1 text-ink-2">By {p.author} · <a className="link" href={p.licenseUrl} target="_blank" rel="noopener noreferrer license">{p.license}</a></p>
              <a className="link mt-1 inline-block" href={p.source} target="_blank" rel="noopener noreferrer">Source on Wikimedia Commons ↗</a>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

import Link from "next/link";
import topicIndex from "@/data/project-topics.json";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { getCatalogue } from "@/lib/projects-data";
import { toDiscovery } from "@/lib/catalogue";
import { GROUPS, TECH } from "@/lib/tech";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Technology Explorer — Learn the Stack Behind Projects",
  description: "Explore Python, Java, Android, React, MySQL, TensorFlow, OpenCV, Arduino, ESP32, Raspberry Pi, Blockchain and more — what to learn, what to install, viva questions and related projects.",
  path: "/technologies",
});

const GROUP_COLOR: Record<string, string> = { Languages: "#345fe9", Mobile: "#e66c4f", Web: "#2346b8", "AI & Data": "#702b70", "Hardware & IoT": "#087f66", Databases: "#c9971f", Blockchain: "#3b2a45" };

export default async function TechnologiesPage() {
  const { items } = await getCatalogue();
  const d = toDiscovery(items);
  const topicCount = (re?: RegExp) => (re ? topicIndex.filter((t) => re.test(`${t.title} ${t.categories.join(" ")}`)).length : 0);
  return (
    <>
      <Breadcrumbs items={[{ name: "Technologies", path: "/technologies" }]} />
      <PageHero eyebrow={`Technology explorer · ${TECH.length} technologies`} title="Understand the technology before you commit to a project." lead="Each page explains what the technology does, what you'll learn, what to install, what examiners ask — and which projects use it." />
      <nav aria-label="Technology groups" className="container-x mb-10">
        <ul className="flex flex-wrap gap-2">{GROUPS.map((g) => <li key={g}><a href={`#${g.replace(/\W+/g, "-").toLowerCase()}`} className="chip"><span className="h-2 w-2 rounded-full" style={{ background: GROUP_COLOR[g] }} aria-hidden />{g}</a></li>)}</ul>
      </nav>
      <div className="container-x space-y-14 pb-10">
        {GROUPS.map((g) => (
          <section key={g} id={g.replace(/\W+/g, "-").toLowerCase()} aria-labelledby={`h-${g}`} className="scroll-mt-28">
            <h2 id={`h-${g}`} className="t-h3 mb-5 flex items-center gap-3"><span className="h-3 w-3 rounded-full" style={{ background: GROUP_COLOR[g] }} aria-hidden />{g}</h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {TECH.filter((t) => t.group === g).map((t) => {
                const projects = d.filter((p) => p.techSlugs.includes(t.slug)).length;
                const ideas = topicCount(t.topicMatch);
                return (
                  <li key={t.slug}>
                    <Link href={`/technologies/${t.slug}`} className="sheet lift group flex h-full flex-col p-5">
                      <span className="font-display text-xl font-semibold group-hover:text-plum">{t.name}</span>
                      <span className="mt-2 flex-1 text-[0.95rem] text-ink-2">{t.summary}</span>
                      <span className="t-meta mt-4 flex gap-4 border-t border-line pt-3 text-muted">
                        <span>{projects} project{projects === 1 ? "" : "s"}</span>
                        {ideas > 0 && <span>{ideas} topic idea{ideas === 1 ? "" : "s"}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

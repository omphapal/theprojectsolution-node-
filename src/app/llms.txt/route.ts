import { abs, SERVICES, SITE } from "@/lib/site";
import { getCounts } from "@/lib/projects-data";
import { TRACKS } from "@/lib/catalogue";
import { GUIDES } from "@/lib/guides";

export const dynamic = "force-dynamic";

export async function GET() {
  const counts = await getCounts();
  const lines = [
    `# ${SITE.name}`, "", `> ${SITE.description}`, "",
    "## Key pages",
    `- [Explore projects](${abs("/projects")}): searchable final-year project catalogue`,
    `- [Unlock Projects](${abs("/finder")}): seven-step wizard, transparent project matching from the real catalogue`,
    `- [Customize My Project](${abs("/custom-project")}): one-page request with idea, technologies, optional GitHub repository, images and PDFs`,
    `- [Project ideas](${abs("/projects?kind=topic")}): ${counts.ideas} project ideas from our topic lists`,
    `- [Technologies](${abs("/technologies")}): learning pages per technology`,
    `- [Learning Hub](${abs("/learn")}): guides from topic selection to viva`,
    `- [Contact](${abs("/contact")})`, "",
    "## Services", ...SERVICES.map((s) => `- [${s.title}](${abs(`/services/${s.slug}`)}): ${s.summary}`), "",
    // Project names open after a short form on the site, so this index lists domains and counts, not titles.
    "## Project domains", ...Object.values(TRACKS).filter((t) => counts.domains[t.key]).map((t) => `- [${t.label}](${abs(`/projects?track=${t.key}`)}): ${counts.domains[t.key]} projects and ideas`), "",
    "## Guides", ...GUIDES.map((g) => `- [${g.title}](${abs(`/learn/${g.slug}`)})`),
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}

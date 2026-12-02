import { abs, SERVICES, SITE } from "@/lib/site";
import { getCatalogue } from "@/lib/projects-data";
import { GUIDES } from "@/lib/guides";

export const dynamic = "force-dynamic";

export async function GET() {
  const { items } = await getCatalogue();
  const lines = [
    `# ${SITE.name}`, "", `> ${SITE.description}`, "",
    "## Key pages",
    `- [Explore projects](${abs("/projects")}): searchable final-year project catalogue`,
    `- [Project Finder](${abs("/finder")}): six questions, transparent project matching`,
    `- [Idea Lab](${abs("/project-topics")}): 668 topic ideas`,
    `- [Technologies](${abs("/technologies")}): learning pages per technology`,
    `- [Learning Hub](${abs("/learn")}): guides from topic selection to viva`,
    `- [Contact](${abs("/contact")})`, "",
    "## Services", ...SERVICES.map((s) => `- [${s.title}](${abs(`/services/${s.slug}`)}): ${s.summary}`), "",
    "## Projects", ...items.map((x) => `- [${x.title}](${abs(`/projects/${x.slug}`)}): ${x.category ?? ""}`), "",
    "## Guides", ...GUIDES.map((g) => `- [${g.title}](${abs(`/learn/${g.slug}`)})`),
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}

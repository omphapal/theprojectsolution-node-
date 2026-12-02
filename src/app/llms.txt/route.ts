import { abs, SERVICES, SITE } from "@/lib/site";
import { listProjects } from "@/lib/api/services";

export const dynamic = "force-dynamic";

export async function GET() {
  const p = await listProjects({ featured: true, pageSize: 20 }, 300);
  const lines = [
    `# ${SITE.name}`, "", `> ${SITE.description}`, "",
    "## Key pages", `- [Projects](${abs("/projects")}): searchable engineering project catalogue`, `- [Custom project brief](${abs("/custom-project")}): describe your own project requirements`,
    `- [Services](${abs("/services")}): what we offer`, `- [FAQ](${abs("/faq")}): common questions`, `- [Contact](${abs("/contact")})`, "",
    "## Services", ...SERVICES.map((s) => `- [${s.title}](${abs(`/services/${s.slug}`)}): ${s.summary}`), "",
    ...(p.ok && p.data.items.length ? ["## Featured projects", ...p.data.items.map((x) => `- [${x.title}](${abs(`/projects/${x.slug}`)})`)] : []),
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}

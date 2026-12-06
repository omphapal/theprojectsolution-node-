import { abs, SERVICES, SITE } from "@/lib/site";
import { getCounts } from "@/lib/projects-data";
import { TRACKS } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

export async function GET() {
  const counts = await getCounts();
  const out = [`# ${SITE.name} — full index`, "", SITE.description, "", "## Services", ""];
  SERVICES.forEach((s) => out.push(`### ${s.title}`, s.summary, `Includes: ${s.detail.join("; ")}.`, abs(`/services/${s.slug}`), ""));
  // The catalogue is locked behind a short form on the site, so names and details are not published here.
  out.push("## Project catalogue", "", `${counts.total} final-year projects and ideas (${counts.ideas} ideas). Names, full details, technology stacks and viva questions open after a short form at ${abs("/projects")}.`, "");
  Object.values(TRACKS).filter((t) => counts.domains[t.key]).forEach((t) => out.push(`- ${t.label}: ${counts.domains[t.key]} — ${abs(`/projects?track=${t.key}`)}`));
  out.push("");
  return new Response(out.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}

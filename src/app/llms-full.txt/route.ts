import { abs, SERVICES, SITE } from "@/lib/site";
import { getCatalogue } from "@/lib/projects-data";

export const dynamic = "force-dynamic";

export async function GET() {
  const { items } = await getCatalogue();
  const out = [`# ${SITE.name} — full index`, "", SITE.description, "", "## Services", ""];
  SERVICES.forEach((s) => out.push(`### ${s.title}`, s.summary, `Includes: ${s.detail.join("; ")}.`, abs(`/services/${s.slug}`), ""));
  out.push("## Projects", "");
  items.forEach((x) => out.push(
    `### ${x.title}`, [x.category, x.branch].filter(Boolean).join(" · "), x.abstract ?? "",
    x.technologies?.length ? `Technologies: ${x.technologies.join(", ")}.` : "",
    x.features?.length ? `Features: ${x.features.join("; ")}.` : "",
    x.deliverables?.length ? `Deliverables: ${x.deliverables.join("; ")}.` : "",
    abs(`/projects/${x.slug}`), "",
  ));
  return new Response(out.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}

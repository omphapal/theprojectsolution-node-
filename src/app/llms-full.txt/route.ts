import { abs, SERVICES, SITE } from "@/lib/site";
import { listProjects } from "@/lib/api/services";

export const dynamic = "force-dynamic";

export async function GET() {
  const p = await listProjects({ pageSize: 200 }, 300);
  const out = [`# ${SITE.name} — full index`, "", SITE.description, "", "## Services", ""];
  SERVICES.forEach((s) => out.push(`### ${s.title}`, s.summary, `Covers: ${s.benefits.join("; ")}.`, `Technologies: ${s.tech.join(", ")}.`, abs(`/services/${s.slug}`), ""));
  if (p.ok) {
    out.push("## Published projects", "");
    p.data.items.forEach((x) => out.push(`### ${x.title}`, [x.category, x.branch, x.projectType].filter(Boolean).join(" · "), x.abstract ?? "", x.technologies?.length ? `Technologies: ${x.technologies.join(", ")}.` : "", abs(`/projects/${x.slug}`), ""));
  }
  return new Response(out.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}

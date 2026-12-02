// Parse live theprojectsolution.in listing + detail HTML into a JSON catalogue.
const fs = require("fs");
const path = require("path");
const dir = process.argv[2];
const out = process.argv[3];
const dec = (s) => s.replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const strip = (s) => dec(s.replace(/<[^>]+>/g, " "));
const listing = fs.readFileSync(path.join(dir, "projects.html"), "utf8");
const cards = listing.split('<article class="project-card">').slice(1);
const items = cards.map((c, i) => {
  const slug = c.match(/project\.php\?slug=([a-z0-9-]+)/)[1];
  const branch = strip(c.match(/badge-branch">([^<]+)/)?.[1] ?? "");
  const type = strip(c.match(/badge-type">([^<]+)/)?.[1] ?? "");
  const title = strip(c.match(/class="project-title">\s*<a[^>]*>([^<]+)/)[1]);
  const technologies = [...c.matchAll(/tech-tag">([^<]+)/g)].map((m) => strip(m[1]));
  const d = fs.readFileSync(path.join(dir, "project-pages", `${slug}.html`), "utf8");
  const section = (h) => {
    const m = d.match(new RegExp(`<h2>${h}</h2>\\s*<ul[^>]*>([\\s\\S]*?)</ul>`));
    return m ? [...m[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => strip(x[1])) : [];
  };
  const abstract = strip(d.match(/<h2>Abstract<\/h2>\s*<p>([\s\S]*?)<\/p>/)?.[1] ?? "");
  const crumbCat = d.match(/projects\.php\?cat=([a-z0-9-]+)">([^<]+)/);
  return {
    slug, title, branch, projectType: type, category: crumbCat ? strip(crumbCat[2]) : type, categorySlug: crumbCat?.[1],
    abstract, technologies, features: section("Key Features"), deliverables: section("What You Get"),
    sourceUrl: `https://www.theprojectsolution.in/project.php?slug=${slug}`, listingOrder: i + 1,
  };
});
fs.writeFileSync(out, JSON.stringify({ source: "https://www.theprojectsolution.in/projects.php", capturedAt: "2026-12-02", note: "Captured verbatim from the live public website. Fields not shown publicly are intentionally absent.", projects: items }, null, 2));
console.log(items.length, "projects");
for (const p of items) console.log(`${p.slug} | ${p.branch} | ${p.projectType} | ${p.category} | ${p.technologies.join(", ")} | f${p.features.length} d${p.deliverables.length} | ${p.abstract.length}`);

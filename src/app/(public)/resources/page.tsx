import Link from "next/link";
import Photo from "@/components/ui/Photo";
import { Breadcrumbs, Empty, PageHero, Unavailable } from "@/components/ui/Bits";
import { listArticles } from "@/lib/api/services";
import { meta } from "@/lib/seo";
import topicIndex from "@/data/project-topics.json";

export const metadata = meta({
  title: "Engineering Project Resource Centre",
  description: "Find source-backed project topics, published technical articles, frequently asked questions and the project brief form.",
  path: "/resources",
});

const resourceLinks = [
  { n: "01", title: "Project topic bank", description: "Search titles from the supplied final-year lists with their original PDF references.", href: "/project-topics", action: "Browse source topics", meta: `${topicIndex.length} distinct titles` },
  { n: "02", title: "Frequently asked questions", description: "Read answers published by The Project Solution about project guidance and enquiries.", href: "/faq", action: "Read FAQs" },
  { n: "03", title: "Build a project brief", description: "Share your course, project topic and requirements through the existing guided form.", href: "/custom-project", action: "Start a project brief" },
  { n: "04", title: "Engineering showcase", description: "Explore the interactive engineering demonstrations available on this site.", href: "/showcase", action: "Open the showcase" },
];

export default async function ResourcesPage() {
  const articles = await listArticles(1);
  return (
    <>
      <Breadcrumbs items={[{ name: "Resources", path: "/resources" }]} />
      <PageHero eyebrow="Student resource centre" title="A useful next step for every project question." lead="Browse source-backed topic ideas, published articles and practical ways to get guidance. Only resources that exist on this site are listed here." />

      <section className="container-x pb-16" aria-label="Project resources">
        <ul className="divide-y hairline border-y hairline">
          {resourceLinks.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="group grid gap-4 py-7 transition-colors sm:grid-cols-[3rem_1fr_auto] sm:items-center sm:gap-6">
                <span className="font-mono text-sm text-signal">{item.n}</span>
                <span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xl font-medium tracking-tight sm:text-2xl">{item.title}{item.meta && <span className="rounded-full bg-cobalt/8 px-3 py-1 font-mono text-[0.65rem] font-normal text-cobalt">{item.meta}</span>}</span>
                  <span className="mt-2 block max-w-2xl text-sm leading-relaxed text-slate-soft">{item.description}</span>
                </span>
                <span className="text-sm font-medium text-cobalt underline-offset-4 group-hover:underline">{item.action} ↗</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y hairline bg-ivory py-16" aria-labelledby="published-articles">
        <div className="container-x">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div><p className="eyebrow mb-3">Knowledge centre</p><h2 id="published-articles" className="h2">Published technical articles</h2><p className="mt-4 max-w-xl text-slate-soft">Articles are shown from the site content service. No placeholder guides or unverified downloads are listed.</p></div>
            <Link href="/knowledge" className="font-medium underline underline-offset-4">All articles ↗</Link>
          </div>
          {!articles.ok ? <div className="mt-8"><Unavailable what="Published articles" /></div> : articles.data.items.length === 0 ? <div className="mt-8"><Empty title="No articles have been published yet." /></div> : (
            <div className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {articles.data.items.slice(0, 6).map((article) => (
                <article key={article.slug}>
                  <Link href={`/articles/${article.slug}`} className="group block">
                    {article.imageUrl && <Photo src={article.imageUrl} alt={article.title} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" ratio="aspect-[16/10]" className="rounded-2xl" />}
                    <h3 className={`${article.imageUrl ? "mt-4" : "border-t hairline pt-5"} text-xl font-medium group-hover:underline group-hover:underline-offset-4`}>{article.title}</h3>
                    {article.excerpt && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-soft">{article.excerpt}</p>}
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}

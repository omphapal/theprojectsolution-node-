import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { breadcrumbJsonLd } from "@/lib/seo";

export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export function Breadcrumbs({ items }: { items: { name: string; path: string }[] }) {
  const all = [{ name: "Home", path: "/" }, ...items];
  return (
    <>
      <nav aria-label="Breadcrumb" className="container-x pt-6 text-sm text-slate-soft">
        <ol className="flex flex-wrap items-center gap-1.5">
          {all.map((it, i) => (
            <li key={it.path} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRight size={14} aria-hidden />}
              {i === all.length - 1 ? <span aria-current="page" className="text-ink">{it.name}</span> : <Link className="hover:text-ink underline-offset-4 hover:underline" href={it.path}>{it.name}</Link>}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd data={breadcrumbJsonLd(all)} />
    </>
  );
}

export function SectionHead({ eyebrow, title, lead, dark }: { eyebrow?: string; title: string; lead?: string; dark?: boolean }) {
  return (
    <div className="max-w-3xl">
      {eyebrow && <p className={`eyebrow mb-4 ${dark ? "!text-white/60" : ""}`}>{eyebrow}</p>}
      <h2 className="h2">{title}</h2>
      {lead && <p className={`mt-5 text-lg leading-relaxed ${dark ? "text-white/70" : "text-slate-soft"}`}>{lead}</p>}
    </div>
  );
}

export function Unavailable({ what, detail }: { what: string; detail?: string }) {
  return (
    <div role="status" className="rounded-2xl border border-dashed hairline bg-ivory p-8 text-center">
      <p className="font-medium">{what} is not available right now.</p>
      <p className="mt-1 text-sm text-slate-soft">{detail ?? "The content service did not respond. Please try again shortly."}</p>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border hairline bg-ivory p-10 text-center">
      <p className="text-lg font-medium">{title}</p>
      {children && <div className="mt-2 text-sm text-slate-soft">{children}</div>}
    </div>
  );
}

export function ArrowLink({ href, children, dark }: { href: string; children: React.ReactNode; dark?: boolean }) {
  return (
    <Link href={href} className={`group inline-flex items-center gap-1.5 font-medium underline-offset-[6px] hover:underline ${dark ? "text-white" : "text-ink"}`}>
      {children}
      <ArrowUpRight size={16} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

export function PageHero({ eyebrow, title, lead }: { eyebrow?: string; title: string; lead?: string }) {
  return (
    <header className="container-x pb-10 pt-10 md:pb-14 md:pt-14">
      {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
      <h1 className="h2 max-w-4xl !text-[clamp(2.2rem,5vw,4.2rem)]">{title}</h1>
      {lead && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-soft">{lead}</p>}
    </header>
  );
}

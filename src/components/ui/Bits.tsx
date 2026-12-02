import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { breadcrumbJsonLd } from "@/lib/seo";

export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export function Breadcrumbs({ items, dark }: { items: { name: string; path: string }[]; dark?: boolean }) {
  const all = [{ name: "Home", path: "/" }, ...items];
  return (
    <>
      <nav aria-label="Breadcrumb" className={`container-x relative z-10 pt-6 text-sm ${dark ? "text-white/70" : "text-muted"}`}>
        <ol className="flex flex-wrap items-center gap-1.5">
          {all.map((it, i) => (
            <li key={it.path} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRight size={14} aria-hidden />}
              {i === all.length - 1 ? <span aria-current="page" className={dark ? "text-white" : "text-ink"}>{it.name}</span> : <Link className={`underline-offset-4 hover:underline ${dark ? "hover:text-white" : "hover:text-ink"}`} href={it.path}>{it.name}</Link>}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd data={breadcrumbJsonLd(all)} />
    </>
  );
}

/** Section heading. `eyebrow` is rendered as a short mono label and should carry information. */
export function SectionHead({ eyebrow, title, lead, dark, id }: { eyebrow?: string; title: React.ReactNode; lead?: string; dark?: boolean; id?: string }) {
  return (
    <div className="max-w-3xl">
      {eyebrow && <p className={`t-meta mb-3 ${dark ? "text-white/65" : "text-muted"}`}>{eyebrow}</p>}
      <h2 id={id} className="t-h2">{title}</h2>
      {lead && <p className={`mt-4 text-lg leading-relaxed ${dark ? "text-white/75" : "text-ink-2"}`}>{lead}</p>}
    </div>
  );
}

export function Unavailable({ what, detail }: { what: string; detail?: string }) {
  return (
    <div role="status" className="rounded-2xl border border-dashed border-line-strong bg-card p-8 text-center">
      <p className="font-semibold">{what} is not available right now.</p>
      <p className="mt-1 text-sm text-muted">{detail ?? "The content service did not respond. Please try again shortly."}</p>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line-strong bg-card p-10 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function ArrowLink({ href, children, dark }: { href: string; children: React.ReactNode; dark?: boolean }) {
  return (
    <Link href={href} className={`group inline-flex min-h-11 items-center gap-1.5 font-semibold underline-offset-[6px] hover:underline ${dark ? "text-white" : "text-ink"}`}>
      {children}
      <ArrowUpRight size={16} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

export function PageHero({ eyebrow, title, lead, children }: { eyebrow?: string; title: React.ReactNode; lead?: string; children?: React.ReactNode }) {
  return (
    <header className="relative isolate">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[34rem] overflow-hidden">
        <div className="aurora aurora-a left-[-6%] top-10 h-80 w-80 bg-[#7b3fe4]/35" />
        <div className="aurora aurora-b right-[4%] top-0 h-72 w-96 bg-[#22c7e8]/30" />
        <div className="aurora aurora-c left-[40%] top-40 h-64 w-72 bg-[#ff6a63]/22" />
      </div>
      <div className="container-x pb-10 pt-8 md:pb-14 md:pt-12">
        {eyebrow && <p className="glass-light t-meta mb-5 inline-flex !rounded-full px-3.5 py-1.5 font-medium text-violet-ink">{eyebrow}</p>}
        <h1 className="t-h1 max-w-4xl">{title}</h1>
        {lead && <p className="t-lead mt-5">{lead}</p>}
        {children}
      </div>
    </header>
  );
}

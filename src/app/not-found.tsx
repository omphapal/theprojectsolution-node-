import Link from "next/link";

export default function NotFound() {
  return (
    <main className="container-x grid min-h-dvh place-content-center py-24 text-center">
      <p className="eyebrow">404</p>
      <h1 className="display mt-4 !text-[clamp(2.2rem,6vw,4.5rem)]">This page doesn&rsquo;t exist.</h1>
      <p className="mx-auto mt-5 max-w-md text-slate-soft">The link may be broken or the page may have been removed.</p>
      <div className="mt-8 flex justify-center gap-3"><Link href="/" className="btn btn-dark">Go home</Link><Link href="/projects" className="btn btn-ghost">Browse projects</Link></div>
    </main>
  );
}
